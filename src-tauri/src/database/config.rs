//! Database connection configuration.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use super::metadata::DatabaseType;
use super::ssh::SshConfig;

/// Configuration for database connections.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ConnectionConfig {
    /// SQLite connection configuration
    SQLite(SQLiteConfig),
    /// PostgreSQL connection configuration
    PostgreSQL(PostgreSQLConfig),
    /// MySQL connection configuration (future)
    #[allow(dead_code)]
    MySQL(MySQLConfig),
}

impl ConnectionConfig {
    /// Get the database type for this configuration.
    pub fn database_type(&self) -> DatabaseType {
        match self {
            ConnectionConfig::SQLite(_) => DatabaseType::SQLite,
            ConnectionConfig::PostgreSQL(_) => DatabaseType::PostgreSQL,
            ConnectionConfig::MySQL(_) => DatabaseType::MySQL,
        }
    }
}

/// SQLite connection configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SQLiteConfig {
    /// Path to the SQLite database file
    pub path: PathBuf,
    /// Whether to open in read-only mode
    #[serde(default)]
    pub read_only: bool,
}

/// PostgreSQL connection configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PostgreSQLConfig {
    /// Host address
    pub host: String,
    /// Port number
    pub port: u16,
    /// Database name
    pub database: String,
    /// Username
    pub username: String,
    /// Password (should be retrieved from credential store)
    #[serde(skip_serializing)]
    pub password: Option<String>,
    /// Whether to use SSL
    #[serde(default)]
    pub use_ssl: bool,
    /// Optional SSH tunnel configuration
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ssh_tunnel: Option<SshConfig>,
}

/// MySQL connection configuration (future).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct MySQLConfig {
    /// Host address
    pub host: String,
    /// Port number
    pub port: u16,
    /// Database name
    pub database: String,
    /// Username
    pub username: String,
    /// Password (should be retrieved from credential store)
    #[serde(skip_serializing)]
    pub password: Option<String>,
    /// Whether to use SSL
    #[serde(default)]
    pub use_ssl: bool,
    /// Optional SSH tunnel configuration
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ssh_tunnel: Option<SshConfig>,
}
