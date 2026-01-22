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

                Ok(Workspace {
                    id: record.id,
                    name: record.name,
                    database_type,
                    connection_config,
                    created_at: record.created_at,
                    last_accessed: record.last_accessed,
                    database_summary: record.database_summary,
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

        Ok(Workspace {
            id: record.id,
            name: record.name,
            database_type,
            connection_config,
            created_at: record.created_at,
            last_accessed: record.last_accessed,
            database_summary: record.database_summary,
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
    pub fn delete_workspace(&self, workspace_id: &str) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        diesel::delete(workspaces::table.find(workspace_id)).execute(&mut conn)?;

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
