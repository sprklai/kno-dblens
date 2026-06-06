//! Database-agnostic connection method layer.
//!
//! This module provides a layered architecture for database connections that
//! separates connection methods (how to reach the database) from database
//! providers (how to speak the database protocol).
//!
//! # Architecture
//!
//! ```text
//! ConnectionConfig
//! ├── DatabaseTarget    // What: database type, credentials
//! └── ConnectionMethod  // How: direct, SSH, pooler, etc.
//! ```
//!
//! # Example
//!
//! ```rust,ignore
//! use crate::database::methods::*;
//!
//! // Define what to connect to
//! let target = DatabaseTarget {
//!     database_type: DatabaseType::PostgreSQL,
//!     database: "mydb".to_string(),
//!     username: "user".to_string(),
//!     password: Some("pass".to_string()),
//!     ssl_config: None,
//! };
//!
//! // Define how to reach it
//! let method = ConnectionMethod::SshTunnel {
//!     bastion: SshConfig { /* ... */ },
//!     target_host: "db.internal".to_string(),
//!     target_port: 5432,
//! };
//!
//! // Create resolver from config
//! let resolver = create_resolver(&method)?;
//! let resolved = resolver.resolve().await?;
//! ```

mod types;
mod trait_def;

mod direct_tcp;
mod local_file;
mod ssh_tunnel;

pub use types::*;
pub use trait_def::*;

pub use direct_tcp::DirectTcpResolver;
pub use local_file::LocalFileResolver;
pub use ssh_tunnel::SshTunnelResolver;

use crate::database::error::DbError;

/// Create a connection resolver from a configuration.
///
/// This factory function creates the appropriate resolver implementation
/// based on the configuration method.
///
/// # Errors
///
/// Returns `DbError` if the configuration method is not supported or if
/// the configuration is invalid.
pub fn create_resolver(
    config: &ConnectionMethod,
) -> Result<Box<dyn ConnectionResolver>, DbError> {
    match config {
        ConnectionMethod::DirectTcp { .. } => {
            DirectTcpResolver::from_config(config)
                .map(|r| Box::new(r) as Box<dyn ConnectionResolver>)
                .ok_or_else(|| {
                    DbError::Config("Failed to create DirectTcp resolver".to_string())
                })
        }
        ConnectionMethod::SshTunnel { .. } => {
            SshTunnelResolver::from_config(config)
                .map(|r| Box::new(r) as Box<dyn ConnectionResolver>)
                .ok_or_else(|| {
                    DbError::Config("Failed to create SshTunnel resolver".to_string())
                })
        }
        ConnectionMethod::LocalFile { .. } => {
            LocalFileResolver::from_config(config)
                .map(|r| Box::new(r) as Box<dyn ConnectionResolver>)
                .ok_or_else(|| {
                    DbError::Config("Failed to create LocalFile resolver".to_string())
                })
        }
        ConnectionMethod::ConnectionPoolerUrl { .. } => {
            // TODO: Implement in future
            Err(DbError::Config(
                "Connection pooler method not yet implemented".to_string(),
            ))
        }
        ConnectionMethod::ConnectionString { .. } => {
            // TODO: Implement in future
            Err(DbError::Config(
                "Connection string parsing not yet implemented".to_string(),
            ))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::ssh::SshConfig;
    use std::path::PathBuf;

    #[test]
    fn test_create_resolver_direct_tcp() {
        let config = ConnectionMethod::DirectTcp {
            host: "localhost".to_string(),
            port: 5432,
        };

        let resolver = create_resolver(&config).unwrap();
        assert!(resolver.name().contains("Direct TCP"));
    }

    #[test]
    fn test_create_resolver_ssh_tunnel() {
        let bastion = SshConfig {
            host: "bastion.example.com".to_string(),
            port: 22,
            username: "sshuser".to_string(),
            ..Default::default()
        };

        let config = ConnectionMethod::SshTunnel {
            bastion,
            target_host: "db.internal".to_string(),
            target_port: 5432,
        };

        let resolver = create_resolver(&config).unwrap();
        assert!(resolver.name().contains("SSH Tunnel"));
    }

    #[test]
    fn test_create_resolver_local_file() {
        let config = ConnectionMethod::LocalFile {
            path: PathBuf::from("/tmp/test.db"),
            read_only: true,
        };

        let resolver = create_resolver(&config).unwrap();
        assert!(resolver.name().contains("Local File"));
    }

    #[test]
    fn test_create_resolver_unsupported() {
        let config = ConnectionMethod::ConnectionPoolerUrl {
            url: "postgresql://...".to_string(),
        };

        assert!(create_resolver(&config).is_err());
    }
}
