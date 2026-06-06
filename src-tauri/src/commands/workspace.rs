use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, State};
use serde_json;

use crate::database::DbPool;
use crate::database::config::{ConnectionConfig, PostgreSQLConfig, SQLiteConfig};
use crate::database::connection_manager::ConnectionManager;
use crate::database::mongodb_config::MongoDBConfig;
use crate::database::metadata::DatabaseType;
use crate::database::ssh::{SshAuth, SshConfig, SshTunnelService};
use crate::services::credential_store::{CredentialStore, CredentialError};
use crate::services::workspace::{Workspace, WorkspaceManager};

/// Response for workspace creation
#[derive(Debug, Serialize)]
pub struct WorkspaceResponse {
    pub id: String,
    pub name: String,
    pub database_type: String,
    pub connection_config: serde_json::Value,
    pub created_at: String,
    pub last_accessed: String,
}

impl From<Workspace> for WorkspaceResponse {
    fn from(workspace: Workspace) -> Self {
        let database_type_str = match workspace.database_type {
            DatabaseType::SQLite => "SQLite".to_string(),
            DatabaseType::PostgreSQL => "PostgreSQL".to_string(),
            DatabaseType::MySQL => "MySQL".to_string(),
            DatabaseType::MongoDB => "MongoDB".to_string(),
        };

        let connection_config_json =
            serde_json::to_value(&workspace.connection_config).unwrap_or(serde_json::Value::Null);

        Self {
            id: workspace.id,
            name: workspace.name,
            database_type: database_type_str,
            connection_config: connection_config_json,
            created_at: workspace.created_at,
            last_accessed: workspace.last_accessed,
        }
    }
}

/// Response for connection testing
#[derive(Debug, Serialize)]
pub struct ConnectionTestResult {
    pub success: bool,
    pub error: Option<String>,
    pub metadata: Option<ConnectionMetadata>,
}

#[derive(Debug, Serialize)]
pub struct ConnectionMetadata {
    pub table_count: usize,
    pub file_size: u64,
}

/// Create a new workspace and connect to a database (SQLite, PostgreSQL, or MySQL)
/// Supports both file-based SQLite and network databases with optional SSH tunneling
#[tauri::command]
pub fn create_workspace_command(
    name: String,
    pool: State<'_, DbPool>,
    // SQLite parameters (optional, defaults to SQLite if only db_path provided)
    db_path: Option<String>,
    // Network database parameters
    database_type: Option<String>,
    host: Option<String>,
    port: Option<u16>,
    database: Option<String>,
    username: Option<String>,
    password: Option<String>,
    use_ssl: Option<bool>,
    ssh_tunnel: Option<SshConfig>,
) -> Result<WorkspaceResponse, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Determine database type from parameters or default to SQLite
    let db_type = database_type.as_deref().unwrap_or("SQLite");

    // Clone password and ssh_tunnel for saving to keyring after workspace creation
    let password_for_keyring = password.clone();
    let ssh_tunnel_for_keyring = ssh_tunnel.clone();

    let config = match db_type {
        "SQLite" => {
            let path = db_path.ok_or("SQLite requires db_path parameter")?;
            ConnectionConfig::SQLite(SQLiteConfig {
                path: PathBuf::from(path),
                read_only: true, // Always read-only for safety
            })
        }
        "PostgreSQL" => {
            let host = host.ok_or("PostgreSQL requires host parameter")?;
            let port = port.unwrap_or(5432);
            let database = database.ok_or("PostgreSQL requires database parameter")?;
            let username = username.ok_or("PostgreSQL requires username parameter")?;

            ConnectionConfig::PostgreSQL(PostgreSQLConfig {
                host,
                port,
                database,
                username,
                password,
                use_ssl: use_ssl.unwrap_or(false),
                ssh_tunnel,
            })
        }
        "MySQL" => {
            let host = host.ok_or("MySQL requires host parameter")?;
            let port = port.unwrap_or(3306);
            let database = database.ok_or("MySQL requires database parameter")?;
            let username = username.ok_or("MySQL requires username parameter")?;

            ConnectionConfig::MySQL(crate::database::config::MySQLConfig {
                host,
                port,
                database,
                username,
                password,
                use_ssl: use_ssl.unwrap_or(false),
                ssh_tunnel,
            })
        }
        "MongoDB" => {
            let host = host.ok_or("MongoDB requires host parameter")?;
            let port = port.unwrap_or(27017);
            let database = database.ok_or("MongoDB requires database parameter")?;

            let mut config = MongoDBConfig::new(&host, &database).with_port(port);

            if let Some(user) = username {
                if let Some(pass) = password.clone() {
                    config = config.with_credentials(user, pass);
                }
            }

            if let Some(ssl) = use_ssl {
                config = config.with_tls(ssl);
            }

            if let Some(ssh) = ssh_tunnel {
                config = config.with_ssh_tunnel(ssh);
            }

            ConnectionConfig::MongoDB(config)
        }
        _ => return Err(format!("Unsupported database type: {}", db_type)),
    };

    // Create the workspace first to get the workspace_id
    let workspace = workspace_manager
        .create_workspace(name, config)
        .map_err(|e| format!("Failed to create workspace: {}", e))?;

    let workspace_id = &workspace.id;

    // Save database password to keyring if provided
    if let Some(db_password) = &password_for_keyring {
        let store = CredentialStore::new();
        if let Err(e) = store.save_database_password(workspace_id, db_password) {
            // Log the error but don't fail the workspace creation
            eprintln!("Warning: Failed to save database password to keyring: {}", e);
        }
    }

    // Save SSH credentials to keyring if provided
    if let Some(ssh_config) = &ssh_tunnel_for_keyring {
        save_ssh_credentials_for_workspace(workspace_id, ssh_config)?;
    }

    Ok(WorkspaceResponse::from(workspace))
}

/// List all workspaces
#[tauri::command]
pub fn list_workspaces_command(pool: State<'_, DbPool>) -> Result<Vec<WorkspaceResponse>, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    workspace_manager
        .list_workspaces()
        .map(|workspaces| {
            workspaces
                .into_iter()
                .map(WorkspaceResponse::from)
                .collect()
        })
        .map_err(|e| format!("Failed to list workspaces: {}", e))
}

/// Switch to a different workspace
#[tauri::command]
pub fn switch_workspace_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<WorkspaceResponse, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Update last accessed timestamp
    workspace_manager
        .update_last_accessed(&workspace_id)
        .map_err(|e| format!("Failed to update workspace: {}", e))?;

    // Get the workspace details
    workspace_manager
        .get_workspace(&workspace_id)
        .map(WorkspaceResponse::from)
        .map_err(|e| format!("Failed to get workspace: {}", e))
}

/// Rename a workspace
#[tauri::command]
pub fn rename_workspace_command(
    workspace_id: String,
    new_name: String,
    pool: State<'_, DbPool>,
) -> Result<WorkspaceResponse, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    workspace_manager
        .rename_workspace(&workspace_id, new_name)
        .map(WorkspaceResponse::from)
        .map_err(|e| format!("Failed to rename workspace: {}", e))
}

/// Update workspace connection configuration
#[tauri::command]
pub async fn update_workspace_connection_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
    // Workspace name (optional)
    new_name: Option<String>,
    // SQLite parameters
    db_path: Option<String>,
    // Network database parameters
    database_type: Option<String>,
    host: Option<String>,
    port: Option<u16>,
    database: Option<String>,
    username: Option<String>,
    password: Option<String>,
    use_ssl: Option<bool>,
    ssh_tunnel: Option<SshConfig>,
) -> Result<WorkspaceResponse, String> {
    // Invalidate cached provider before updating config
    connection_manager.remove_provider(&workspace_id).await;
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Determine database type from parameters or get from existing workspace
    let db_type = database_type.as_deref();
    
    let config = if let Some(dt) = db_type {
        match dt {
            "SQLite" => {
                let path = db_path.ok_or("SQLite requires db_path parameter")?;
                ConnectionConfig::SQLite(SQLiteConfig {
                    path: PathBuf::from(path),
                    read_only: true,
                })
            }
            "PostgreSQL" => {
                let host = host.ok_or("PostgreSQL requires host parameter")?;
                let port = port.unwrap_or(5432);
                let database = database.ok_or("PostgreSQL requires database parameter")?;
                let username = username.ok_or("PostgreSQL requires username parameter")?;

                ConnectionConfig::PostgreSQL(PostgreSQLConfig {
                    host,
                    port,
                    database,
                    username,
                    password,
                    use_ssl: use_ssl.unwrap_or(false),
                    ssh_tunnel,
                })
            }
            "MySQL" => {
                let host = host.ok_or("MySQL requires host parameter")?;
                let port = port.unwrap_or(3306);
                let database = database.ok_or("MySQL requires database parameter")?;
                let username = username.ok_or("MySQL requires username parameter")?;

                ConnectionConfig::MySQL(crate::database::config::MySQLConfig {
                    host,
                    port,
                    database,
                    username,
                    password,
                    use_ssl: use_ssl.unwrap_or(false),
                    ssh_tunnel,
                })
            }
            _ => return Err(format!("Unsupported database type: {}", dt)),
        }
    } else {
        // No database type change, keep existing config but update credentials
        let existing_workspace = workspace_manager
            .get_workspace(&workspace_id)
            .map_err(|e| format!("Failed to get workspace: {}", e))?;
        
        match &existing_workspace.connection_config {
            ConnectionConfig::SQLite(sqlite) => {
                let path = db_path.unwrap_or_else(|| sqlite.path.to_string_lossy().to_string());
                ConnectionConfig::SQLite(SQLiteConfig {
                    path: PathBuf::from(path),
                    read_only: sqlite.read_only,
                })
            }
            ConnectionConfig::PostgreSQL(pg) => {
                ConnectionConfig::PostgreSQL(PostgreSQLConfig {
                    host: host.unwrap_or_else(|| pg.host.clone()),
                    port: port.unwrap_or(pg.port),
                    database: database.unwrap_or_else(|| pg.database.clone()),
                    username: username.unwrap_or_else(|| pg.username.clone()),
                    password: password.or_else(|| pg.password.clone()),
                    use_ssl: pg.use_ssl,
                    ssh_tunnel: ssh_tunnel.or_else(|| pg.ssh_tunnel.clone()),
                })
            }
            ConnectionConfig::MySQL(mysql) => {
                ConnectionConfig::MySQL(crate::database::config::MySQLConfig {
                    host: host.unwrap_or_else(|| mysql.host.clone()),
                    port: port.unwrap_or(mysql.port),
                    database: database.unwrap_or_else(|| mysql.database.clone()),
                    username: username.unwrap_or_else(|| mysql.username.clone()),
                    password: password.or_else(|| mysql.password.clone()),
                    use_ssl: mysql.use_ssl,
                    ssh_tunnel: ssh_tunnel.or_else(|| mysql.ssh_tunnel.clone()),
                })
            }
            ConnectionConfig::MongoDB(mongo) => {
                ConnectionConfig::MongoDB(crate::database::mongodb_config::MongoDBConfig {
                    host: host.unwrap_or_else(|| mongo.host.clone()),
                    port: port.unwrap_or(mongo.port),
                    database: database.unwrap_or_else(|| mongo.database.clone()),
                    auth_database: mongo.auth_database.clone(),
                    username: username.or_else(|| mongo.username.clone()),
                    password: password.or_else(|| mongo.password.clone()),
                    auth_mechanism: mongo.auth_mechanism,
                    use_tls: mongo.use_tls,
                    tls_allow_invalid_certificates: mongo.tls_allow_invalid_certificates,
                    ssh_tunnel: ssh_tunnel.or_else(|| mongo.ssh_tunnel.clone()),
                    connect_timeout_ms: mongo.connect_timeout_ms,
                    replica_set: mongo.replica_set.clone(),
                    app_name: mongo.app_name.clone(),
                    direct_connection: mongo.direct_connection,
                })
            }
        }
    };

    workspace_manager
        .update_connection(&workspace_id, config, new_name)
        .map(WorkspaceResponse::from)
        .map_err(|e| format!("Failed to update workspace connection: {}", e))
}

/// Delete a workspace
#[tauri::command]
pub async fn delete_workspace_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<(), String> {
    // Invalidate cached provider before deleting workspace
    connection_manager.remove_provider(&workspace_id).await;

    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    workspace_manager
        .delete_workspace(&workspace_id)
        .map_err(|e| format!("Failed to delete workspace: {}", e))
}

/// Test database connection without creating a workspace
/// Supports SQLite, PostgreSQL, and MySQL with optional SSH tunneling
///
/// If workspace_id is provided, loads the workspace config with credentials from keyring.
/// Otherwise, uses the provided connection parameters (for new workspace testing).
#[tauri::command]
pub async fn test_connection_command(
    // Optional workspace ID - if provided, loads workspace config with keyring credentials
    workspace_id: Option<String>,
    // SQLite parameters (optional, defaults to SQLite if only db_path provided)
    db_path: Option<String>,
    // Network database parameters
    database_type: Option<String>,
    host: Option<String>,
    port: Option<u16>,
    database: Option<String>,
    username: Option<String>,
    password: Option<String>,
    use_ssl: Option<bool>,
    // MongoDB-specific parameters
    auth_database: Option<String>,
    use_tls: Option<bool>,
    ssh_tunnel: Option<SshConfig>,
    pool: State<'_, DbPool>,
) -> Result<ConnectionTestResult, String> {
    use crate::database::providers::ProviderFactory;
    use std::path::Path;

    let config = if let Some(ws_id) = workspace_id {
        // Load workspace config with credentials from keyring
        let workspace_manager = WorkspaceManager::new(pool.inner().clone());
        let workspace = workspace_manager
            .get_workspace(&ws_id)
            .map_err(|e| format!("Failed to load workspace: {}", e))?;
        workspace.connection_config
    } else {
        // Build config from provided parameters (for new workspace testing)
        let db_type = database_type.as_deref().unwrap_or("SQLite");

        match db_type {
            "SQLite" => {
                let path = db_path.ok_or("SQLite requires db_path parameter")?;

                // Check if file exists
                if !Path::new(&path).exists() {
                    return Ok(ConnectionTestResult {
                        success: false,
                        error: Some("Database file not found".to_string()),
                        metadata: None,
                    });
                }

                ConnectionConfig::SQLite(SQLiteConfig {
                    path: PathBuf::from(path),
                    read_only: true,
                })
            }
            "PostgreSQL" => {
                let host = host.ok_or("PostgreSQL requires host parameter")?;
                let port = port.unwrap_or(5432);
                let database = database.ok_or("PostgreSQL requires database parameter")?;
                let username = username.ok_or("PostgreSQL requires username parameter")?;

                ConnectionConfig::PostgreSQL(PostgreSQLConfig {
                    host,
                    port,
                    database,
                    username,
                    password,
                    use_ssl: use_ssl.unwrap_or(false),
                    ssh_tunnel,
                })
            }
            "MySQL" => {
                let host = host.ok_or("MySQL requires host parameter")?;
                let port = port.unwrap_or(3306);
                let database = database.ok_or("MySQL requires database parameter")?;
                let username = username.ok_or("MySQL requires username parameter")?;

                ConnectionConfig::MySQL(crate::database::config::MySQLConfig {
                    host,
                    port,
                    database,
                    username,
                    password,
                    use_ssl: use_ssl.unwrap_or(false),
                    ssh_tunnel,
                })
            }
            "MongoDB" => {
                let host = host.ok_or("MongoDB requires host parameter")?;
                let port = port.unwrap_or(27017);
                let database = database.ok_or("MongoDB requires database parameter")?;

                let mut config = MongoDBConfig::new(&host, &database).with_port(port);

                if let Some(user) = username {
                    if let Some(pass) = password.clone() {
                        config = config.with_credentials(user, pass);
                    }
                }

                // Set auth database (defaults to "admin" if not specified)
                if let Some(auth_db) = auth_database {
                    config = config.with_auth_database(auth_db);
                }

                // Use use_tls for MongoDB, fallback to use_ssl for backwards compatibility
                if let Some(tls) = use_tls.or(use_ssl) {
                    config = config.with_tls(tls);
                }

                if let Some(ssh) = ssh_tunnel {
                    config = config.with_ssh_tunnel(ssh);
                }

                ConnectionConfig::MongoDB(config)
            }
            _ => {
                return Ok(ConnectionTestResult {
                    success: false,
                    error: Some(format!("Unsupported database type: {}", db_type)),
                    metadata: None,
                })
            }
        }
    };

    // Get file size for SQLite only
    let file_size = if matches!(config, ConnectionConfig::SQLite(_)) {
        if let ConnectionConfig::SQLite(ref sqlite_config) = config {
            std::fs::metadata(&sqlite_config.path)
                .map(|m| m.len())
                .unwrap_or(0)
        } else {
            0
        }
    } else {
        0
    };

    // Try to connect and get table count
    match ProviderFactory::create(config).await {
        Ok(provider) => match provider.get_tables().await {
            Ok(tables) => Ok(ConnectionTestResult {
                success: true,
                error: None,
                metadata: Some(ConnectionMetadata {
                    table_count: tables.len(),
                    file_size,
                }),
            }),
            Err(e) => Ok(ConnectionTestResult {
                success: false,
                error: Some(format!("Failed to read database schema: {}", e)),
                metadata: None,
            }),
        },
        Err(e) => Ok(ConnectionTestResult {
            success: false,
            error: Some(format!("Failed to connect: {}", e)),
            metadata: None,
        }),
    }
}

/// Test SSH connection without creating a tunnel or database connection
#[tauri::command]
pub async fn test_ssh_connection_command(
    ssh_config: SshConfig,
) -> Result<ConnectionTestResult, String> {
    match SshTunnelService::test_ssh_authentication(&ssh_config).await {
        Ok(_) => Ok(ConnectionTestResult {
            success: true,
            error: None,
            metadata: None,
        }),
        Err(e) => Ok(ConnectionTestResult {
            success: false,
            error: Some(format!("SSH connection failed: {}", e)),
            metadata: None,
        }),
    }
}

/// Disconnect from a workspace (currently a no-op, but included for future use)
#[tauri::command]
pub fn disconnect_workspace_command(_workspace_id: String) -> Result<(), String> {
    // In the current architecture, we don't maintain persistent connections
    // This command is included for API completeness and future enhancements
    Ok(())
}

/// Response for SSH credential operations
#[derive(Debug, Serialize)]
pub struct SshCredentialResult {
    pub success: bool,
    pub has_password: bool,
    pub has_passphrase: bool,
}

/// Helper function to save SSH credentials to keyring for a workspace
///
/// This is used internally when creating workspaces with SSH tunnel configuration.
fn save_ssh_credentials_for_workspace(
    workspace_id: &str,
    ssh_config: &SshConfig,
) -> Result<(), String> {
    let store = CredentialStore::new();

    match &ssh_config.auth {
        SshAuth::Password { password } => {
            store
                .save_ssh_password(workspace_id, password)
                .map_err(|e| format!("Failed to save SSH password: {}", e))?;
        }
        SshAuth::PrivateKey { passphrase, .. } => {
            if let Some(pass) = passphrase {
                store
                    .save_ssh_passphrase(workspace_id, pass)
                    .map_err(|e| format!("Failed to save SSH passphrase: {}", e))?;
            }
        }
    }

    Ok(())
}

/// Save SSH credentials to keyring for a workspace
///
/// This command extracts SSH credentials from the SshConfig and stores them securely.
/// The password or passphrase is removed from the config before returning, so it
/// can be safely stored in the workspace configuration.
#[tauri::command]
pub fn save_ssh_credentials_command(
    workspace_id: String,
    mut ssh_config: SshConfig,
) -> Result<(SshConfig, SshCredentialResult), String> {
    let store = CredentialStore::new();

    let mut has_password = false;
    let mut has_passphrase = false;

    // Extract and save credentials based on auth type
    match &ssh_config.auth {
        SshAuth::Password { password } => {
            store
                .save_ssh_password(&workspace_id, password)
                .map_err(|e| match e {
                    CredentialError::KeyringError(ke) => {
                        format!("Failed to access keyring: {}", ke)
                    }
                    CredentialError::NotFound(_, _) => {
                        "Credential not found".to_string()
                    }
                    _ => format!("Failed to save SSH password: {}", e),
                })?;
            has_password = true;

            // Clear password from config after saving
            ssh_config.auth = SshAuth::Password {
                password: String::new(),
            };
        }
        SshAuth::PrivateKey { key_path, passphrase } => {
            if let Some(pass) = passphrase {
                store
                    .save_ssh_passphrase(&workspace_id, pass)
                    .map_err(|e| match e {
                        CredentialError::KeyringError(ke) => {
                            format!("Failed to access keyring: {}", ke)
                        }
                        CredentialError::NotFound(_, _) => {
                            "Credential not found".to_string()
                        }
                        _ => format!("Failed to save SSH passphrase: {}", e),
                    })?;
                has_passphrase = true;
            }

            // Clear passphrase from config after saving
            ssh_config.auth = SshAuth::PrivateKey {
                key_path: key_path.clone(),
                passphrase: None,
            };
        }
    }

    Ok((
        ssh_config,
        SshCredentialResult {
            success: true,
            has_password,
            has_passphrase,
        },
    ))
}

/// Get SSH credentials from keyring for a workspace
///
/// This command retrieves SSH credentials from the keyring and returns them.
/// The credentials can then be used to populate the SSH configuration.
#[tauri::command]
pub fn get_ssh_credentials_command(
    workspace_id: String,
) -> Result<SshCredentialResult, String> {
    let store = CredentialStore::new();
    let (has_password, has_passphrase) = store.ssh_credentials_exist(&workspace_id);

    Ok(SshCredentialResult {
        success: true,
        has_password,
        has_passphrase,
    })
}

/// Retrieve SSH password from keyring for a workspace
#[tauri::command]
pub fn get_ssh_password_command(
    workspace_id: String,
) -> Result<String, String> {
    let store = CredentialStore::new();
    store
        .get_ssh_password(&workspace_id)
        .map_err(|e| match e {
            CredentialError::NotFound(_, id) => {
                format!("SSH password not found for workspace: {}", id)
            }
            _ => format!("Failed to get SSH password: {}", e),
        })
}

/// Retrieve SSH passphrase from keyring for a workspace
#[tauri::command]
pub fn get_ssh_passphrase_command(
    workspace_id: String,
) -> Result<String, String> {
    let store = CredentialStore::new();
    store
        .get_ssh_passphrase(&workspace_id)
        .map_err(|e| match e {
            CredentialError::NotFound(_, id) => {
                format!("SSH passphrase not found for workspace: {}", id)
            }
            _ => format!("Failed to get SSH passphrase: {}", e),
        })
}

/// Delete SSH credentials from keyring for a workspace
///
/// This command removes all SSH credentials (password and passphrase) from the keyring.
#[tauri::command]
pub fn delete_ssh_credentials_command(
    workspace_id: String,
) -> Result<SshCredentialResult, String> {
    let store = CredentialStore::new();

    // Delete password if it exists
    let password_result = store.delete_ssh_password(&workspace_id);

    // Delete passphrase if it exists
    let passphrase_result = store.delete_ssh_passphrase(&workspace_id);

    // Check results
    let had_password = password_result.is_ok();
    let had_passphrase = passphrase_result.is_ok();

    // At least one should have been deleted if any existed
    if !had_password && !had_passphrase {
        // Try to check if credentials existed
        let (has_password, has_passphrase) = store.ssh_credentials_exist(&workspace_id);
        if has_password || has_passphrase {
            return Err("Failed to delete SSH credentials".to_string());
        }
        // Credentials didn't exist, which is fine
    }

    Ok(SshCredentialResult {
        success: true,
        has_password: false,
        has_passphrase: false,
    })
}

/// Response for database password operations
#[derive(Debug, Serialize)]
pub struct DatabasePasswordResult {
    pub success: bool,
    pub has_password: bool,
}

/// Update database password for an existing workspace
///
/// This command allows updating the database password stored in the keyring
/// for an existing workspace. Use this after migrating workspaces or when
/// passwords have changed.
#[tauri::command]
pub fn update_workspace_password_command(
    workspace_id: String,
    _pool: State<'_, DbPool>,
    password: String,
) -> Result<DatabasePasswordResult, String> {
    let store = CredentialStore::new();

    // Save the new password to keyring
    store
        .save_database_password(&workspace_id, &password)
        .map_err(|e| format!("Failed to save database password: {}", e))?;

    Ok(DatabasePasswordResult {
        success: true,
        has_password: true,
    })
}

/// Check if a workspace has a database password stored in the keyring
///
/// This command helps identify workspaces that need password migration.
/// Returns true if the password exists in the keyring, false otherwise.
#[tauri::command]
pub fn has_database_password_command(
    workspace_id: String,
) -> Result<DatabasePasswordResult, String> {
    let store = CredentialStore::new();
    let has_password = store.database_password_exists(&workspace_id);

    Ok(DatabasePasswordResult {
        success: true,
        has_password,
    })
}

/// Get workspaces that need password migration
///
/// This command returns a list of workspace IDs for PostgreSQL and MySQL workspaces
/// that don't have their database passwords stored in the keyring.
/// These workspaces were created before the password migration was implemented.
#[tauri::command]
pub fn get_workspaces_needing_password_migration(
    pool: State<'_, DbPool>,
) -> Result<Vec<String>, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());
    let workspaces = workspace_manager
        .list_workspaces()
        .map_err(|e| format!("Failed to list workspaces: {}", e))?;

    let store = CredentialStore::new();
    let mut needs_migration = Vec::new();

    for workspace in workspaces {
        // Only check PostgreSQL, MySQL, and MongoDB workspaces (network databases with passwords)
        match workspace.database_type {
            DatabaseType::PostgreSQL | DatabaseType::MySQL | DatabaseType::MongoDB => {
                if !store.database_password_exists(&workspace.id) {
                    needs_migration.push(workspace.id);
                }
            }
            DatabaseType::SQLite => {
                // SQLite doesn't need password migration
            }
        }
    }

    Ok(needs_migration)
}

/// Delete database password from keyring for a workspace
#[tauri::command]
pub fn delete_database_password_command(
    workspace_id: String,
) -> Result<DatabasePasswordResult, String> {
    let store = CredentialStore::new();

    store
        .delete_database_password(&workspace_id)
        .map_err(|e| format!("Failed to delete database password: {}", e))?;

    Ok(DatabasePasswordResult {
        success: true,
        has_password: false,
    })
}

/// Connection details saved in store for a workspace
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionDetails {
    pub workspace_id: String,
    pub database_type: String,
    pub host: Option<String>,
    pub port: Option<u16>,
    pub database: Option<String>,
    pub username: Option<String>,
    pub ssh_enabled: Option<bool>,
    pub ssh_host: Option<String>,
    pub ssh_port: Option<u16>,
    pub ssh_username: Option<String>,
    pub last_updated: String,
}

/// Save connection details to Tauri store for a workspace
#[tauri::command]
pub async fn save_connection_details_command(
    app_handle: AppHandle,
    workspace_id: String,
    database_type: String,
    host: Option<String>,
    port: Option<u16>,
    database: Option<String>,
    username: Option<String>,
    ssh_enabled: Option<bool>,
    ssh_host: Option<String>,
    ssh_port: Option<u16>,
    ssh_username: Option<String>,
) -> Result<(), String> {
    use tauri::Manager;

    let store_path = app_handle
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?
        .join("connection_details.json");

    let store_result = tauri_plugin_store::StoreBuilder::new(&app_handle, store_path).build();
    let store = store_result.map_err(|e| format!("Failed to create store: {}", e))?;

    let details = ConnectionDetails {
        workspace_id: workspace_id.clone(),
        database_type,
        host,
        port,
        database,
        username,
        ssh_enabled,
        ssh_host,
        ssh_port,
        ssh_username,
        last_updated: chrono::Utc::now().to_rfc3339(),
    };

    // Serialize to JSON value for storage
    let json_value = serde_json::to_value(&details)
        .map_err(|e| format!("Failed to serialize connection details: {}", e))?;

    store.set(workspace_id, json_value);
    store
        .save()
        .map_err(|e| format!("Failed to save store: {}", e))?;

    Ok(())
}

/// Load connection details from Tauri store for a workspace
#[tauri::command]
pub async fn load_connection_details_command(
    app_handle: AppHandle,
    workspace_id: String,
) -> Result<Option<ConnectionDetails>, String> {
    use tauri::Manager;

    let store_path = app_handle
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?
        .join("connection_details.json");

    let store_result = tauri_plugin_store::StoreBuilder::new(&app_handle, store_path).build();
    let store = store_result.map_err(|e| format!("Failed to create store: {}", e))?;

    if let Some(json_value) = store.get(&workspace_id) {
        let details: ConnectionDetails = serde_json::from_value(json_value.clone())
            .map_err(|e| format!("Failed to deserialize connection details: {}", e))?;
        Ok(Some(details))
    } else {
        Ok(None)
    }
}

/// Delete connection details from Tauri store for a workspace
#[tauri::command]
pub async fn delete_connection_details_command(
    app_handle: AppHandle,
    workspace_id: String,
) -> Result<(), String> {
    use tauri::Manager;

    let store_path = app_handle
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?
        .join("connection_details.json");

    let store_result = tauri_plugin_store::StoreBuilder::new(&app_handle, store_path).build();
    let store = store_result.map_err(|e| format!("Failed to create store: {}", e))?;

    store.delete(&workspace_id);
    store
        .save()
        .map_err(|e| format!("Failed to save store: {}", e))?;

    Ok(())
}
