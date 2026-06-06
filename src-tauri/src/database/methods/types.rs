//! Core types for database-agnostic connection methods.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use crate::database::metadata::DatabaseType;
use crate::database::ssh::SshConfig;

/// Connection endpoint after method resolution.
///
/// This represents the actual endpoint that a database provider should
/// connect to, after any connection method processing (e.g., SSH tunnel
/// establishment, hostname resolution).
#[derive(Debug, Clone)]
pub enum ConnectionEndpoint {
    /// TCP endpoint (for PostgreSQL, MySQL, and other network databases)
    Tcp { host: String, port: u16 },
    /// File path (for SQLite and other file-based databases)
    File { path: PathBuf },
}

impl ConnectionEndpoint {
    /// Check if this is a TCP endpoint.
    pub fn is_tcp(&self) -> bool {
        matches!(self, ConnectionEndpoint::Tcp { .. })
    }

    /// Check if this is a file endpoint.
    pub fn is_file(&self) -> bool {
        matches!(self, ConnectionEndpoint::File { .. })
    }
}

/// Cleanup callback type for connection resources.
///
/// When a connection method establishes resources (like SSH tunnels),
/// it provides a cleanup callback that will be called when the
/// connection is closed.
pub type CleanupCallback = Box<
    dyn FnOnce() -> core::pin::Pin<
        Box<dyn std::future::Future<Output = ()> + Send>,
    > + Send,
>;

/// Represents a resolved connection ready for database protocol.
///
/// This is the output of [`ConnectionMethod::resolve()`]. It contains
/// the effective endpoint and an optional cleanup callback.
pub struct ResolvedConnection {
    /// The effective connection endpoint
    pub endpoint: ConnectionEndpoint,
    /// Optional cleanup callback (e.g., close SSH tunnel)
    pub cleanup: Option<CleanupCallback>,
}

impl ResolvedConnection {
    /// Create a new resolved connection without cleanup.
    pub fn new(endpoint: ConnectionEndpoint) -> Self {
        Self {
            endpoint,
            cleanup: None,
        }
    }

    /// Create a new resolved connection with cleanup callback.
    pub fn with_cleanup(
        endpoint: ConnectionEndpoint,
        cleanup: CleanupCallback,
    ) -> Self {
        Self {
            endpoint,
            cleanup: Some(cleanup),
        }
    }
}

/// SSL/TLS configuration for database connections.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SslConfig {
    /// Whether SSL/TLS is enabled
    pub enabled: bool,
    /// Whether to accept invalid certificates (development mode)
    #[serde(default)]
    pub accept_invalid_certs: bool,
}

impl Default for SslConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            accept_invalid_certs: false,
        }
    }
}

/// Database target information (protocol-agnostic).
///
/// This structure contains information about WHAT database to connect to,
/// independent of HOW to reach it (which is the concern of ConnectionMethod).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DatabaseTarget {
    /// The type of database
    pub database_type: DatabaseType,
    /// Database name
    pub database: String,
    /// Username for authentication
    pub username: String,
    /// Password (should typically be retrieved from credential store)
    #[serde(skip_serializing)]
    pub password: Option<String>,
    /// SSL/TLS configuration
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ssl_config: Option<SslConfig>,
}

impl DatabaseTarget {
    /// Create a new database target.
    pub fn new(
        database_type: DatabaseType,
        database: impl Into<String>,
        username: impl Into<String>,
    ) -> Self {
        Self {
            database_type,
            database: database.into(),
            username: username.into(),
            password: None,
            ssl_config: None,
        }
    }

    /// Set the password.
    pub fn with_password(mut self, password: impl Into<String>) -> Self {
        self.password = Some(password.into());
        self
    }

    /// Set the SSL configuration.
    pub fn with_ssl(mut self, enabled: bool) -> Self {
        self.ssl_config = Some(SslConfig {
            enabled,
            accept_invalid_certs: false,
        });
        self
    }

    /// Check if SSL is enabled.
    pub fn ssl_enabled(&self) -> bool {
        self.ssl_config
            .as_ref()
            .map(|c| c.enabled)
            .unwrap_or(false)
    }
}

/// Connection method configuration.
///
/// This enum defines HOW to reach a database. Each variant represents a
/// different connection method that can be resolved to a concrete endpoint.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "method")]
pub enum ConnectionMethod {
    /// Direct TCP connection to database.
    ///
    /// Use this when the database is directly accessible on the network.
    DirectTcp {
        /// Database hostname or IP address
        host: String,
        /// Database port number
        port: u16,
    },

    /// Connection through SSH tunnel.
    ///
    /// Use this when the database is behind a firewall or not directly
    /// accessible. The SSH tunnel will forward a local port to the remote
    /// database through the bastion host.
    SshTunnel {
        /// SSH bastion host configuration
        bastion: SshConfig,
        /// Target database hostname (as seen from bastion)
        target_host: String,
        /// Target database port
        target_port: u16,
    },

    /// Local file connection.
    ///
    /// Use this for file-based databases like SQLite.
    LocalFile {
        /// Path to the database file
        path: PathBuf,
        /// Whether to open in read-only mode
        #[serde(default)]
        read_only: bool,
    },

    /// Connection pooler URL (future).
    ///
    /// Use this for managed database services with connection pooling.
    #[serde(rename = "connection_pooler")]
    ConnectionPoolerUrl {
        /// Connection pooler URL
        url: String,
    },

    /// Connection string for auto-detection (future).
    ///
    /// The connection method will be auto-detected from the string format.
    ConnectionString {
        /// Database connection string
        connection_string: String,
    },
}

impl ConnectionMethod {
    /// Get a display name for this connection method.
    pub fn name(&self) -> String {
        match self {
            ConnectionMethod::DirectTcp { host, port } => {
                format!("Direct TCP ({}:{})", host, port)
            }
            ConnectionMethod::SshTunnel {
                bastion,
                target_host,
                target_port,
            } => {
                format!(
                    "SSH Tunnel via {}@{}:{} -> {}:{}",
                    bastion.username, bastion.host, bastion.port, target_host, target_port
                )
            }
            ConnectionMethod::LocalFile { path, read_only } => {
                let mode = if *read_only { "read-only" } else { "read-write" };
                format!("Local File ({}, {})", path.display(), mode)
            }
            ConnectionMethod::ConnectionPoolerUrl { url } => {
                format!("Connection Pooler ({})", url)
            }
            ConnectionMethod::ConnectionString {
                connection_string,
            } => {
                // Truncate for security
                let truncated = if connection_string.len() > 50 {
                    format!("{}...", &connection_string[..47])
                } else {
                    connection_string.clone()
                };
                format!("Connection String ({})", truncated)
            }
        }
    }

    /// Check if this method supports the given database type.
    pub fn supports_database_type(&self, db_type: DatabaseType) -> bool {
        match (self, db_type) {
            (ConnectionMethod::LocalFile { .. }, DatabaseType::SQLite) => true,
            (ConnectionMethod::DirectTcp { .. }, DatabaseType::PostgreSQL) => true,
            (ConnectionMethod::DirectTcp { .. }, DatabaseType::MySQL) => true,
            (ConnectionMethod::SshTunnel { .. }, DatabaseType::PostgreSQL) => true,
            (ConnectionMethod::SshTunnel { .. }, DatabaseType::MySQL) => true,
            (ConnectionMethod::ConnectionPoolerUrl { .. }, DatabaseType::PostgreSQL) => true,
            _ => false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_connection_endpoint_is_tcp() {
        let endpoint = ConnectionEndpoint::Tcp {
            host: "localhost".to_string(),
            port: 5432,
        };
        assert!(endpoint.is_tcp());
        assert!(!endpoint.is_file());
    }

    #[test]
    fn test_connection_endpoint_is_file() {
        let endpoint = ConnectionEndpoint::File {
            path: PathBuf::from("/tmp/test.db"),
        };
        assert!(endpoint.is_file());
        assert!(!endpoint.is_tcp());
    }

    #[test]
    fn test_database_target_builder() {
        let target = DatabaseTarget::new(
            DatabaseType::PostgreSQL,
            "mydb",
            "user",
        )
        .with_password("pass")
        .with_ssl(true);

        assert_eq!(target.database, "mydb");
        assert_eq!(target.password, Some("pass".to_string()));
        assert!(target.ssl_enabled());
    }

    #[test]
    fn test_connection_method_name() {
        let method = ConnectionMethod::DirectTcp {
            host: "localhost".to_string(),
            port: 5432,
        };
        assert_eq!(method.name(), "Direct TCP (localhost:5432)");
    }

    #[test]
    fn test_method_supports_database_type() {
        let direct = ConnectionMethod::DirectTcp {
            host: "localhost".to_string(),
            port: 5432,
        };
        assert!(direct.supports_database_type(DatabaseType::PostgreSQL));
        assert!(direct.supports_database_type(DatabaseType::MySQL));
        assert!(!direct.supports_database_type(DatabaseType::SQLite));

        let file = ConnectionMethod::LocalFile {
            path: PathBuf::from("/tmp/test.db"),
            read_only: true,
        };
        assert!(file.supports_database_type(DatabaseType::SQLite));
        assert!(!file.supports_database_type(DatabaseType::PostgreSQL));
    }

    #[test]
    fn test_ssl_config_default() {
        let config = SslConfig::default();
        assert!(!config.enabled);
        assert!(!config.accept_invalid_certs);
    }
}
