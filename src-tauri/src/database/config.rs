//! Database connection configuration.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use super::metadata::DatabaseType;
use super::methods::{ConnectionMethod, DatabaseTarget};
use super::mongodb_config::MongoDBConfig;
use super::ssh::SshConfig;

/// Configuration for database connections.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ConnectionConfig {
    /// SQLite connection configuration
    SQLite(SQLiteConfig),
    /// PostgreSQL connection configuration
    PostgreSQL(PostgreSQLConfig),
    /// MySQL connection configuration
    #[allow(dead_code)]
    MySQL(MySQLConfig),
    /// MongoDB connection configuration
    MongoDB(MongoDBConfig),
}

impl ConnectionConfig {
    /// Get the database type for this configuration.
    pub fn database_type(&self) -> DatabaseType {
        match self {
            ConnectionConfig::SQLite(_) => DatabaseType::SQLite,
            ConnectionConfig::PostgreSQL(_) => DatabaseType::PostgreSQL,
            ConnectionConfig::MySQL(_) => DatabaseType::MySQL,
            ConnectionConfig::MongoDB(_) => DatabaseType::MongoDB,
        }
    }

    /// Convert legacy configuration to the new database-agnostic format.
    ///
    /// This method converts the legacy `ConnectionConfig` to a tuple of
    /// `(DatabaseTarget, ConnectionMethod)` that can be used with the
    /// new `connect_resolved()` API.
    ///
    /// # Example
    ///
    /// ```rust,ignore
    /// let config = ConnectionConfig::PostgreSQL(pg_config);
    /// let (target, method) = config.to_new_format();
    /// let resolver = create_resolver(&method)?;
    /// let resolved = resolver.resolve().await?;
    /// provider.connect_resolved(target, resolved).await?;
    /// ```
    pub fn to_new_format(&self) -> (DatabaseTarget, ConnectionMethod) {
        match self {
            ConnectionConfig::SQLite(cfg) => {
                let db_path = cfg.path.to_string_lossy().to_string();
                let target = DatabaseTarget::new(DatabaseType::SQLite, &db_path, "");
                let method = ConnectionMethod::LocalFile {
                    path: cfg.path.clone(),
                    read_only: cfg.read_only,
                };
                (target, method)
            }
            ConnectionConfig::PostgreSQL(cfg) => {
                let mut target = DatabaseTarget::new(DatabaseType::PostgreSQL, &cfg.database, &cfg.username);
                if let Some(pwd) = &cfg.password {
                    target = target.with_password(pwd.clone());
                }
                if cfg.use_ssl {
                    target = target.with_ssl(true);
                }

                let method = if let Some(ssh) = &cfg.ssh_tunnel {
                    ConnectionMethod::SshTunnel {
                        bastion: ssh.clone(),
                        target_host: cfg.host.clone(),
                        target_port: cfg.port,
                    }
                } else {
                    ConnectionMethod::DirectTcp {
                        host: cfg.host.clone(),
                        port: cfg.port,
                    }
                };

                (target, method)
            }
            ConnectionConfig::MySQL(cfg) => {
                let mut target = DatabaseTarget::new(DatabaseType::MySQL, &cfg.database, &cfg.username);
                if let Some(pwd) = &cfg.password {
                    target = target.with_password(pwd.clone());
                }
                if cfg.use_ssl {
                    target = target.with_ssl(true);
                }

                let method = if let Some(ssh) = &cfg.ssh_tunnel {
                    ConnectionMethod::SshTunnel {
                        bastion: ssh.clone(),
                        target_host: cfg.host.clone(),
                        target_port: cfg.port,
                    }
                } else {
                    ConnectionMethod::DirectTcp {
                        host: cfg.host.clone(),
                        port: cfg.port,
                    }
                };

                (target, method)
            }
            ConnectionConfig::MongoDB(cfg) => {
                let target = cfg.to_database_target();

                let method = if let Some(ssh) = &cfg.ssh_tunnel {
                    ConnectionMethod::SshTunnel {
                        bastion: ssh.clone(),
                        target_host: cfg.host.clone(),
                        target_port: cfg.port,
                    }
                } else {
                    ConnectionMethod::DirectTcp {
                        host: cfg.host.clone(),
                        port: cfg.port,
                    }
                };

                (target, method)
            }
        }
    }

    /// Get the connection method type from this configuration.
    ///
    /// This is useful for logging or UI display.
    pub fn connection_method_type(&self) -> &'static str {
        match self {
            ConnectionConfig::SQLite(_) => "LocalFile",
            ConnectionConfig::PostgreSQL(cfg) => {
                if cfg.ssh_tunnel.is_some() {
                    "SshTunnel"
                } else {
                    "DirectTcp"
                }
            }
            ConnectionConfig::MySQL(cfg) => {
                if cfg.ssh_tunnel.is_some() {
                    "SshTunnel"
                } else {
                    "DirectTcp"
                }
            }
            ConnectionConfig::MongoDB(cfg) => {
                if cfg.ssh_tunnel.is_some() {
                    "SshTunnel"
                } else {
                    "DirectTcp"
                }
            }
        }
    }

    /// Check if this configuration uses an SSH tunnel.
    pub fn uses_ssh_tunnel(&self) -> bool {
        match self {
            ConnectionConfig::SQLite(_) => false,
            ConnectionConfig::PostgreSQL(cfg) => cfg.ssh_tunnel.is_some(),
            ConnectionConfig::MySQL(cfg) => cfg.ssh_tunnel.is_some(),
            ConnectionConfig::MongoDB(cfg) => cfg.ssh_tunnel.is_some(),
        }
    }

    /// Check if this configuration uses SSL/TLS.
    pub fn uses_ssl(&self) -> bool {
        match self {
            ConnectionConfig::SQLite(_) => false,
            ConnectionConfig::PostgreSQL(cfg) => cfg.use_ssl,
            ConnectionConfig::MySQL(cfg) => cfg.use_ssl,
            ConnectionConfig::MongoDB(cfg) => cfg.use_tls,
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sqlite_to_new_format() {
        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from("/test/db.sqlite"),
            read_only: true,
        });

        let (target, method) = config.to_new_format();

        assert_eq!(target.database_type, DatabaseType::SQLite);
        assert!(target.database.contains("db.sqlite"));

        match method {
            ConnectionMethod::LocalFile { path, read_only } => {
                assert_eq!(path, PathBuf::from("/test/db.sqlite"));
                assert!(read_only);
            }
            _ => panic!("Expected LocalFile method"),
        }
    }

    #[test]
    fn test_postgresql_direct_tcp_to_new_format() {
        let config = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
            host: "localhost".to_string(),
            port: 5432,
            database: "mydb".to_string(),
            username: "user".to_string(),
            password: Some("pass".to_string()),
            use_ssl: true,
            ssh_tunnel: None,
        });

        let (target, method) = config.to_new_format();

        assert_eq!(target.database_type, DatabaseType::PostgreSQL);
        assert_eq!(target.database, "mydb");
        assert_eq!(target.username, "user");
        assert_eq!(target.password, Some("pass".to_string()));
        assert!(target.ssl_enabled());

        match method {
            ConnectionMethod::DirectTcp { host, port } => {
                assert_eq!(host, "localhost");
                assert_eq!(port, 5432);
            }
            _ => panic!("Expected DirectTcp method"),
        }
    }

    #[test]
    fn test_postgresql_ssh_tunnel_to_new_format() {
        use crate::database::ssh::SshAuth;

        let ssh_config = SshConfig {
            host: "bastion.example.com".to_string(),
            port: 22,
            username: "sshuser".to_string(),
            auth: SshAuth::Password {
                password: "sshpass".to_string(),
            },
            local_port: None,
        };

        let config = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
            host: "db.internal".to_string(),
            port: 5432,
            database: "mydb".to_string(),
            username: "dbuser".to_string(),
            password: Some("dbpass".to_string()),
            use_ssl: false,
            ssh_tunnel: Some(ssh_config),
        });

        let (target, method) = config.to_new_format();

        assert_eq!(target.database_type, DatabaseType::PostgreSQL);
        assert_eq!(target.database, "mydb");
        assert!(!target.ssl_enabled());

        match method {
            ConnectionMethod::SshTunnel {
                bastion,
                target_host,
                target_port,
            } => {
                assert_eq!(bastion.host, "bastion.example.com");
                assert_eq!(target_host, "db.internal");
                assert_eq!(target_port, 5432);
            }
            _ => panic!("Expected SshTunnel method"),
        }
    }

    #[test]
    fn test_connection_method_type() {
        let direct_tcp = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
            host: "localhost".to_string(),
            port: 5432,
            database: "mydb".to_string(),
            username: "user".to_string(),
            password: None,
            use_ssl: false,
            ssh_tunnel: None,
        });

        assert_eq!(direct_tcp.connection_method_type(), "DirectTcp");
        assert!(!direct_tcp.uses_ssh_tunnel());
        assert!(!direct_tcp.uses_ssl());
    }

    #[test]
    fn test_uses_ssh_tunnel() {
        use crate::database::ssh::SshAuth;

        let ssh_config = SshConfig {
            host: "bastion".to_string(),
            port: 22,
            username: "user".to_string(),
            auth: SshAuth::Password {
                password: String::new(),
            },
            local_port: None,
        };

        let ssh_tunnel = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
            host: "localhost".to_string(),
            port: 5432,
            database: "mydb".to_string(),
            username: "user".to_string(),
            password: None,
            use_ssl: false,
            ssh_tunnel: Some(ssh_config),
        });

        assert_eq!(ssh_tunnel.connection_method_type(), "SshTunnel");
        assert!(ssh_tunnel.uses_ssh_tunnel());
    }

    #[test]
    fn test_uses_ssl() {
        let ssl_config = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
            host: "localhost".to_string(),
            port: 5432,
            database: "mydb".to_string(),
            username: "user".to_string(),
            password: None,
            use_ssl: true,
            ssh_tunnel: None,
        });

        assert!(ssl_config.uses_ssl());
    }

    #[test]
    fn test_mysql_to_new_format() {
        let config = ConnectionConfig::MySQL(MySQLConfig {
            host: "localhost".to_string(),
            port: 3306,
            database: "mydb".to_string(),
            username: "user".to_string(),
            password: Some("pass".to_string()),
            use_ssl: false,
            ssh_tunnel: None,
        });

        let (target, method) = config.to_new_format();

        assert_eq!(target.database_type, DatabaseType::MySQL);
        assert_eq!(target.database, "mydb");
        assert_eq!(target.username, "user");

        match method {
            ConnectionMethod::DirectTcp { host, port } => {
                assert_eq!(host, "localhost");
                assert_eq!(port, 3306);
            }
            _ => panic!("Expected DirectTcp method"),
        }
    }
}
