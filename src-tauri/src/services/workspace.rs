use chrono::Utc;
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::database::DbPool;
use crate::database::config::ConnectionConfig;
use crate::database::error::DbError;
use crate::database::metadata::DatabaseType;
use crate::database::models::workspace::{
    NewSchemaSnapshotRecord, NewWorkspace, SchemaSnapshotRecord,
};
use crate::database::schema::{schema_snapshots, workspaces};
use crate::services::credential_store::CredentialStore;
use crate::services::schema_fingerprint::SchemaFingerprint;
use crate::services::schema_snapshot::SchemaSnapshot;

/// Workspace domain model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub database_type: DatabaseType,
    pub connection_config: ConnectionConfig,
    pub created_at: String,
    pub last_accessed: String,
    pub database_summary: Option<String>,
    pub llm_provider_id: Option<String>,
    pub llm_model_id: Option<String>,
}

/// Workspace manager service
pub struct WorkspaceManager {
    db_pool: DbPool,
}

impl WorkspaceManager {
    /// Create a new workspace manager
    pub fn new(db_pool: DbPool) -> Self {
        Self { db_pool }
    }

    /// Create a new workspace
    pub fn create_workspace(
        &self,
        name: String,
        config: ConnectionConfig,
    ) -> Result<Workspace, DbError> {
        let mut conn = self.db_pool.get()?;
        let now = Utc::now().to_rfc3339();
        let id = Uuid::new_v4().to_string();

        let database_type = match &config {
            ConnectionConfig::SQLite { .. } => DatabaseType::SQLite,
            ConnectionConfig::PostgreSQL { .. } => DatabaseType::PostgreSQL,
            ConnectionConfig::MySQL { .. } => DatabaseType::MySQL,
            ConnectionConfig::MongoDB { .. } => DatabaseType::MongoDB,
        };

        let config_json = serde_json::to_string(&config)
            .map_err(|e| DbError::Serialization(format!("Failed to serialize config: {}", e)))?;

        let new_workspace = NewWorkspace {
            id: id.clone(),
            name: name.clone(),
            database_type: database_type.to_string(),
            connection_config: config_json,
            created_at: now.clone(),
            last_accessed: now.clone(),
            database_summary: None,
            llm_provider_id: None,
            llm_model_id: None,
        };

        diesel::insert_into(workspaces::table)
            .values(&new_workspace)
            .execute(&mut conn)?;

        Ok(Workspace {
            id,
            name,
            database_type,
            connection_config: config,
            created_at: now.clone(),
            last_accessed: now,
            database_summary: None,
            llm_provider_id: None,
            llm_model_id: None,
        })
    }

    /// List all workspaces
    pub fn list_workspaces(&self) -> Result<Vec<Workspace>, DbError> {
        let mut conn = self.db_pool.get()?;

        let records: Vec<crate::database::models::workspace::Workspace> = workspaces::table
            .order(workspaces::last_accessed.desc())
            .load(&mut conn)?;

        records
            .into_iter()
            .map(|record| {
                let database_type = DatabaseType::from_str(&record.database_type)
                    .map_err(|e| DbError::Serialization(format!("Invalid database type: {}", e)))?;

                let connection_config: ConnectionConfig =
                    serde_json::from_str(&record.connection_config).map_err(|e| {
                        DbError::Serialization(format!("Failed to deserialize config: {}", e))
                    })?;

                // Load credentials from keyring
                let connection_config = self.load_credentials_for_workspace(&record.id, connection_config)?;

                Ok(Workspace {
                    id: record.id,
                    name: record.name,
                    database_type,
                    connection_config,
                    created_at: record.created_at,
                    last_accessed: record.last_accessed,
                    database_summary: record.database_summary,
                    llm_provider_id: record.llm_provider_id,
                    llm_model_id: record.llm_model_id,
                })
            })
            .collect()
    }

    /// Get a workspace by ID
    pub fn get_workspace(&self, workspace_id: &str) -> Result<Workspace, DbError> {
        let mut conn = self.db_pool.get()?;

        let record: crate::database::models::workspace::Workspace =
            workspaces::table.find(workspace_id).first(&mut conn)?;

        let database_type = DatabaseType::from_str(&record.database_type)
            .map_err(|e| DbError::Serialization(format!("Invalid database type: {}", e)))?;

        let connection_config: ConnectionConfig = serde_json::from_str(&record.connection_config)
            .map_err(|e| {
            DbError::Serialization(format!("Failed to deserialize config: {}", e))
        })?;

        // Load credentials from keyring
        let connection_config = self.load_credentials_for_workspace(workspace_id, connection_config)?;

        Ok(Workspace {
            id: record.id,
            name: record.name,
            database_type,
            connection_config,
            created_at: record.created_at,
            last_accessed: record.last_accessed,
            database_summary: record.database_summary,
            llm_provider_id: record.llm_provider_id,
            llm_model_id: record.llm_model_id,
        })
    }

    /// Update last accessed timestamp
    pub fn update_last_accessed(&self, workspace_id: &str) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;
        let now = Utc::now().to_rfc3339();

        diesel::update(workspaces::table.find(workspace_id))
            .set(workspaces::last_accessed.eq(now))
            .execute(&mut conn)?;

        Ok(())
    }

    /// Rename a workspace
    pub fn rename_workspace(&self, workspace_id: &str, new_name: String) -> Result<Workspace, DbError> {
        let mut conn = self.db_pool.get()?;

        diesel::update(workspaces::table.find(workspace_id))
            .set(workspaces::name.eq(&new_name))
            .execute(&mut conn)?;

        self.get_workspace(workspace_id)
    }

    /// Delete a workspace (cascades to snapshots, explanations, annotations)
    ///
    /// This method also cleans up all stored credentials from the keyring,
    /// including database passwords and SSH credentials.
    pub fn delete_workspace(&self, workspace_id: &str) -> Result<(), DbError> {
        // First, get the workspace to check what credentials exist
        let workspace = self.get_workspace(workspace_id);

        // Clean up SSH credentials if they exist
        if workspace.is_ok() {
            let store = CredentialStore::new();
            let _ = store.delete_ssh_password(workspace_id);
            let _ = store.delete_ssh_passphrase(workspace_id);
            let _ = store.delete_database_password(workspace_id);
        }

        // Then delete the workspace from the database
        let mut conn = self.db_pool.get()?;
        diesel::delete(workspaces::table.find(workspace_id)).execute(&mut conn)?;

        Ok(())
    }

    /// Update workspace connection configuration
    ///
    /// This method updates the connection configuration for a workspace while preserving
    /// the workspace's ID, name, and timestamps. It also handles saving new credentials
    /// to the keyring and cleaning up old ones.
    pub fn update_connection(
        &self,
        workspace_id: &str,
        new_config: ConnectionConfig,
        new_name: Option<String>,
    ) -> Result<Workspace, DbError> {
        let mut conn = self.db_pool.get()?;

        // Get the existing workspace to compare configurations
        let existing_workspace = self.get_workspace(workspace_id)?;

        // Determine new database type from config
        let new_database_type = new_config.database_type();

        // Serialize the new config (password is skipped by serialization)
        let config_json = serde_json::to_string(&new_config)
            .map_err(|e| DbError::Serialization(format!("Failed to serialize config: {}", e)))?;

        // Build the update
        use crate::database::schema::workspaces::dsl;

        // Execute the update with optional name change
        if let Some(name) = new_name {
            diesel::update(dsl::workspaces.find(workspace_id))
                .set((
                    dsl::database_type.eq(new_database_type.to_string()),
                    dsl::connection_config.eq(config_json),
                    dsl::name.eq(name),
                ))
                .execute(&mut conn)?;
        } else {
            diesel::update(dsl::workspaces.find(workspace_id))
                .set((
                    dsl::database_type.eq(new_database_type.to_string()),
                    dsl::connection_config.eq(config_json),
                ))
                .execute(&mut conn)?;
        }

        // Save new credentials to keyring
        self.save_new_credentials_for_update(workspace_id, &new_config)?;

        // Delete old SSH credentials if the old config had SSH but new one doesn't
        let had_old_ssh = matches!(
            existing_workspace.connection_config,
            ConnectionConfig::PostgreSQL(ref pg) if pg.ssh_tunnel.is_some()
        ) || matches!(
            existing_workspace.connection_config,
            ConnectionConfig::MySQL(ref mysql) if mysql.ssh_tunnel.is_some()
        );

        let has_new_ssh = matches!(
            new_config,
            ConnectionConfig::PostgreSQL(ref pg) if pg.ssh_tunnel.is_some()
        ) || matches!(
            new_config,
            ConnectionConfig::MySQL(ref mysql) if mysql.ssh_tunnel.is_some()
        );

        if had_old_ssh && !has_new_ssh {
            let store = CredentialStore::new();
            let _ = store.delete_ssh_password(workspace_id);
            let _ = store.delete_ssh_passphrase(workspace_id);
        }

        // Return the updated workspace
        self.get_workspace(workspace_id)
    }

    /// Save credentials from a ConnectionConfig to the keyring during update
    fn save_new_credentials_for_update(
        &self,
        workspace_id: &str,
        config: &ConnectionConfig,
    ) -> Result<(), DbError> {
        let store = CredentialStore::new();

        match config {
            ConnectionConfig::PostgreSQL(pg_config) => {
                if let Some(ref password) = pg_config.password {
                    if !password.is_empty() {
                        store.save_database_password(workspace_id, password)
                            .map_err(|e| DbError::Config(format!("Failed to save database password: {}", e)))?;
                    }
                }
                if let Some(ref ssh_config) = pg_config.ssh_tunnel {
                    self.save_ssh_credentials_for_update(workspace_id, ssh_config)?;
                }
            }
            ConnectionConfig::MySQL(mysql_config) => {
                if let Some(ref password) = mysql_config.password {
                    if !password.is_empty() {
                        store.save_database_password(workspace_id, password)
                            .map_err(|e| DbError::Config(format!("Failed to save database password: {}", e)))?;
                    }
                }
                if let Some(ref ssh_config) = mysql_config.ssh_tunnel {
                    self.save_ssh_credentials_for_update(workspace_id, ssh_config)?;
                }
            }
            ConnectionConfig::MongoDB(mongo_config) => {
                if let Some(ref password) = mongo_config.password {
                    if !password.is_empty() {
                        store.save_database_password(workspace_id, password)
                            .map_err(|e| DbError::Config(format!("Failed to save database password: {}", e)))?;
                    }
                }
                if let Some(ref ssh_config) = mongo_config.ssh_tunnel {
                    self.save_ssh_credentials_for_update(workspace_id, ssh_config)?;
                }
            }
            ConnectionConfig::SQLite(_) => {}
        }

        Ok(())
    }

    /// Save SSH credentials to keyring during update
    fn save_ssh_credentials_for_update(
        &self,
        workspace_id: &str,
        ssh_config: &crate::database::ssh::SshConfig,
    ) -> Result<(), DbError> {
        let store = CredentialStore::new();

        match &ssh_config.auth {
            crate::database::ssh::SshAuth::Password { password } => {
                if !password.is_empty() {
                    store.save_ssh_password(workspace_id, password)
                        .map_err(|e| DbError::Config(format!("Failed to save SSH password: {}", e)))?;
                }
            }
            crate::database::ssh::SshAuth::PrivateKey { passphrase, .. } => {
                if let Some(pass) = passphrase {
                    if !pass.is_empty() {
                        store.save_ssh_passphrase(workspace_id, pass)
                            .map_err(|e| DbError::Config(format!("Failed to save SSH passphrase: {}", e)))?;
                    }
                }
            }
        }

        Ok(())
    }

    /// Save a schema snapshot for a workspace
    pub fn save_schema_snapshot(
        &self,
        workspace_id: &str,
        snapshot: &SchemaSnapshot,
        fingerprint: &SchemaFingerprint,
    ) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;
        let now = Utc::now().to_rfc3339();
        let id = Uuid::new_v4().to_string();

        let snapshot_json = serde_json::to_string(snapshot)
            .map_err(|e| DbError::Serialization(format!("Failed to serialize snapshot: {}", e)))?;

        let new_snapshot = NewSchemaSnapshotRecord {
            id,
            workspace_id: workspace_id.to_string(),
            fingerprint: fingerprint.overall_hash.clone(),
            snapshot_data: snapshot_json,
            created_at: now,
        };

        diesel::insert_into(schema_snapshots::table)
            .values(&new_snapshot)
            .execute(&mut conn)?;

        Ok(())
    }

    /// Get the latest schema snapshot for a workspace
    pub fn get_latest_snapshot(
        &self,
        workspace_id: &str,
    ) -> Result<Option<(SchemaSnapshot, SchemaFingerprint)>, DbError> {
        let mut conn = self.db_pool.get()?;

        let record: Option<SchemaSnapshotRecord> = schema_snapshots::table
            .filter(schema_snapshots::workspace_id.eq(workspace_id))
            .order(schema_snapshots::created_at.desc())
            .first(&mut conn)
            .optional()?;

        match record {
            Some(record) => {
                let snapshot: SchemaSnapshot = serde_json::from_str(&record.snapshot_data)
                    .map_err(|e| {
                        DbError::Serialization(format!("Failed to deserialize snapshot: {}", e))
                    })?;

                // Reconstruct fingerprint from snapshot
                let fingerprint =
                    crate::services::schema_fingerprint::FingerprintService::compute_fingerprint(
                        &snapshot,
                    );

                Ok(Some((snapshot, fingerprint)))
            }
            None => Ok(None),
        }
    }

    /// Save database summary for a workspace
    pub fn save_database_summary(
        &self,
        workspace_id: &str,
        summary: &str,
    ) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        diesel::update(workspaces::table.find(workspace_id))
            .set(workspaces::database_summary.eq(summary))
            .execute(&mut conn)?;

        Ok(())
    }

    /// Get database summary for a workspace
    pub fn get_database_summary(&self, workspace_id: &str) -> Result<Option<String>, DbError> {
        let workspace = self.get_workspace(workspace_id)?;
        Ok(workspace.database_summary)
    }

    /// Load credentials from keyring into a ConnectionConfig
    ///
    /// This function restores database passwords and SSH credentials from the keyring
    /// into a ConnectionConfig that was deserialized from the database (where sensitive
    /// fields are excluded from serialization).
    fn load_credentials_for_workspace(
        &self,
        workspace_id: &str,
        mut config: ConnectionConfig,
    ) -> Result<ConnectionConfig, DbError> {
        let store = CredentialStore::new();

        match &mut config {
            ConnectionConfig::PostgreSQL(pg_config) => {
                // Try to load database password from keyring
                if let Ok(password) = store.get_database_password(workspace_id) {
                    pg_config.password = Some(password);
                }

                // Try to load SSH password/passphrase from keyring
                if let Some(ssh_config) = &mut pg_config.ssh_tunnel {
                    self.load_ssh_credentials(workspace_id, ssh_config)?;
                }
            }
            ConnectionConfig::MySQL(mysql_config) => {
                // Try to load database password from keyring
                if let Ok(password) = store.get_database_password(workspace_id) {
                    mysql_config.password = Some(password);
                }

                // Try to load SSH password/passphrase from keyring
                if let Some(ssh_config) = &mut mysql_config.ssh_tunnel {
                    self.load_ssh_credentials(workspace_id, ssh_config)?;
                }
            }
            ConnectionConfig::MongoDB(mongo_config) => {
                // Try to load database password from keyring
                if let Ok(password) = store.get_database_password(workspace_id) {
                    mongo_config.password = Some(password);
                }

                // Try to load SSH password/passphrase from keyring
                if let Some(ssh_config) = &mut mongo_config.ssh_tunnel {
                    self.load_ssh_credentials(workspace_id, ssh_config)?;
                }
            }
            ConnectionConfig::SQLite(_) => {
                // SQLite doesn't need credentials
            }
        }

        Ok(config)
    }

    /// Load SSH credentials from keyring into an SshConfig
    fn load_ssh_credentials(&self, workspace_id: &str, ssh_config: &mut crate::database::ssh::SshConfig) -> Result<(), DbError> {
        let store = CredentialStore::new();

        match &mut ssh_config.auth {
            crate::database::ssh::SshAuth::Password { password } => {
                if let Ok(stored_password) = store.get_ssh_password(workspace_id) {
                    *password = stored_password;
                }
            }
            crate::database::ssh::SshAuth::PrivateKey { passphrase, .. } => {
                if let Ok(stored_passphrase) = store.get_ssh_passphrase(workspace_id) {
                    *passphrase = Some(stored_passphrase);
                }
            }
        }

        Ok(())
    }

    /// Get LLM configuration for a workspace
    ///
    /// Returns the workspace-specific LLM provider and model IDs.
    /// If NULL, returns None, indicating the global default should be used.
    pub fn get_workspace_llm_config(
        &self,
        workspace_id: &str,
    ) -> Result<(Option<String>, Option<String>), DbError> {
        let workspace = self.get_workspace(workspace_id)?;
        Ok((workspace.llm_provider_id, workspace.llm_model_id))
    }

    /// Update LLM configuration for a workspace
    ///
    /// Sets the workspace-specific LLM provider and model IDs.
    /// Pass None for either parameter to use the global default.
    pub fn update_workspace_llm_config(
        &self,
        workspace_id: &str,
        llm_provider_id: Option<String>,
        llm_model_id: Option<String>,
    ) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        use crate::database::schema::workspaces::dsl;

        diesel::update(dsl::workspaces.find(workspace_id))
            .set((
                dsl::llm_provider_id.eq(llm_provider_id),
                dsl::llm_model_id.eq(llm_model_id),
            ))
            .execute(&mut conn)?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::config::{ConnectionConfig, SQLiteConfig};
    use diesel_migrations::MigrationHarness;
    use std::path::PathBuf;

    fn setup_test_pool() -> DbPool {
        use diesel::r2d2::{self, ConnectionManager};
        use diesel::sqlite::SqliteConnection;

        let manager = ConnectionManager::<SqliteConnection>::new(":memory:");
        let pool = r2d2::Pool::builder()
            .max_size(1)
            .build(manager)
            .expect("Failed to create pool");

        // Run migrations
        let mut conn = pool.get().expect("Failed to get connection");
        conn.run_pending_migrations(crate::database::MIGRATIONS)
            .expect("Failed to run migrations");

        pool
    }

    #[test]
    fn test_create_workspace() {
        let pool = setup_test_pool();
        let manager = WorkspaceManager::new(pool);

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from("/tmp/test.db"),
            read_only: false,
        });

        let workspace = manager
            .create_workspace("Test Workspace".to_string(), config)
            .expect("Failed to create workspace");

        assert_eq!(workspace.name, "Test Workspace");
        assert_eq!(workspace.database_type, DatabaseType::SQLite);
    }

    #[test]
    fn test_list_workspaces() {
        let pool = setup_test_pool();
        let manager = WorkspaceManager::new(pool);

        let config1 = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from("/tmp/test1.db"),
            read_only: false,
        });
        let config2 = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from("/tmp/test2.db"),
            read_only: false,
        });

        manager
            .create_workspace("Workspace 1".to_string(), config1)
            .expect("Failed to create workspace 1");
        manager
            .create_workspace("Workspace 2".to_string(), config2)
            .expect("Failed to create workspace 2");

        let workspaces = manager
            .list_workspaces()
            .expect("Failed to list workspaces");
        assert_eq!(workspaces.len(), 2);
    }

    #[test]
    fn test_delete_workspace_cascade() {
        let pool = setup_test_pool();
        let manager = WorkspaceManager::new(pool);

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from("/tmp/test.db"),
            read_only: false,
        });

        let workspace = manager
            .create_workspace("Test Workspace".to_string(), config)
            .expect("Failed to create workspace");

        manager
            .delete_workspace(&workspace.id)
            .expect("Failed to delete workspace");

        let workspaces = manager
            .list_workspaces()
            .expect("Failed to list workspaces");
        assert_eq!(workspaces.len(), 0);
    }
}
