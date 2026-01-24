use serde::Serialize;
use std::path::PathBuf;
use tauri::State;

use crate::database::DbPool;
use crate::database::config::{ConnectionConfig, PostgreSQLConfig, SQLiteConfig};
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
    ssh_tunnel: Option<SshConfig>,
) -> Result<WorkspaceResponse, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Determine database type from parameters or default to SQLite
    let db_type = database_type.as_deref().unwrap_or("SQLite");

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
                use_ssl: false, // TODO: Add SSL configuration in future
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
                use_ssl: false, // TODO: Add SSL configuration in future
                ssh_tunnel,
            })
        }
        _ => return Err(format!("Unsupported database type: {}", db_type)),
    };

    workspace_manager
        .create_workspace(name, config)
        .map(WorkspaceResponse::from)
        .map_err(|e| format!("Failed to create workspace: {}", e))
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

/// Delete a workspace
#[tauri::command]
pub fn delete_workspace_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    workspace_manager
        .delete_workspace(&workspace_id)
        .map_err(|e| format!("Failed to delete workspace: {}", e))
}

/// Test database connection without creating a workspace
/// Supports SQLite, PostgreSQL, and MySQL with optional SSH tunneling
#[tauri::command]
pub async fn test_connection_command(
    // SQLite parameters (optional, defaults to SQLite if only db_path provided)
    db_path: Option<String>,
    // Network database parameters
    database_type: Option<String>,
    host: Option<String>,
    port: Option<u16>,
    database: Option<String>,
    username: Option<String>,
    password: Option<String>,
    ssh_tunnel: Option<SshConfig>,
) -> Result<ConnectionTestResult, String> {
    use crate::database::providers::ProviderFactory;
    use std::path::Path;

    // Determine database type from parameters or default to SQLite
    let db_type = database_type.as_deref().unwrap_or("SQLite");

    let config = match db_type {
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
                use_ssl: false,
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
                use_ssl: false,
                ssh_tunnel,
            })
        }
        _ => {
            return Ok(ConnectionTestResult {
                success: false,
                error: Some(format!("Unsupported database type: {}", db_type)),
                metadata: None,
            })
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
    match SshTunnelService::test_ssh_connection(&ssh_config).await {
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
