//! Direct TCP connection resolver.

use async_trait::async_trait;

use crate::database::error::DbError;
use crate::database::methods::{
    ConnectionEndpoint, ConnectionResolver, ResolvedConnection, ConnectionMethod as ConnectionMethodConfig,
};

/// Direct TCP connection resolver.
///
/// This resolver provides a direct TCP connection to a database without
/// any intermediate tunneling or proxying. Use this when the database
/// is directly accessible on the network.
///
/// # Example
///
/// ```rust,ignore
/// let resolver = DirectTcpResolver {
///     host: "localhost".to_string(),
///     port: 5432,
/// };
///
/// let resolved = resolver.resolve().await?;
/// assert!(matches!(resolved.endpoint, ConnectionEndpoint::Tcp { .. }));
/// ```
#[derive(Debug, Clone)]
pub struct DirectTcpResolver {
    /// Database hostname or IP address
    pub host: String,
    /// Database port number
    pub port: u16,
}

impl DirectTcpResolver {
    /// Create a new direct TCP resolver.
    pub fn new(host: impl Into<String>, port: u16) -> Self {
        Self {
            host: host.into(),
            port,
        }
    }

    /// Create from configuration.
    pub fn from_config(config: &ConnectionMethodConfig) -> Option<Self> {
        match config {
            ConnectionMethodConfig::DirectTcp { host, port } => Some(Self {
                host: host.clone(),
                port: *port,
            }),
            _ => None,
        }
    }
}

#[async_trait]
impl ConnectionResolver for DirectTcpResolver {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
        log::debug!(
            "Resolving direct TCP connection to {}:{}",
            self.host,
            self.port
        );

        // Direct TCP requires no additional setup
        // Just return the endpoint as-is
        Ok(ResolvedConnection::new(ConnectionEndpoint::Tcp {
            host: self.host.clone(),
            port: self.port,
        }))
    }

    fn name(&self) -> String {
        format!("Direct TCP ({}:{})", self.host, self.port)
    }

    async fn is_available(&self) -> bool {
        // Direct TCP is always "available" - the actual reachability
        // will be determined when the database provider attempts to connect
        true
    }

    fn as_config(&self) -> Option<ConnectionMethodConfig> {
        Some(ConnectionMethodConfig::DirectTcp {
            host: self.host.clone(),
            port: self.port,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_direct_tcp_resolver_resolve() {
        let resolver = DirectTcpResolver::new("localhost", 5432);

        let result = resolver.resolve().await.unwrap();
        assert!(matches!(result.endpoint, ConnectionEndpoint::Tcp { .. }));

        assert!(result.cleanup.is_none());
    }

    #[tokio::test]
    async fn test_direct_tcp_resolver_endpoint() {
        let resolver = DirectTcpResolver::new("db.example.com", 3306);

        let result = resolver.resolve().await.unwrap();
        match result.endpoint {
            ConnectionEndpoint::Tcp { host, port } => {
                assert_eq!(host, "db.example.com");
                assert_eq!(port, 3306);
            }
            _ => panic!("Expected TCP endpoint"),
        }
    }

    #[tokio::test]
    async fn test_direct_tcp_resolver_name() {
        let resolver = DirectTcpResolver::new("192.168.1.100", 5432);
        assert_eq!(resolver.name(), "Direct TCP (192.168.1.100:5432)");
    }

    #[tokio::test]
    async fn test_direct_tcp_resolver_is_available() {
        let resolver = DirectTcpResolver::new("localhost", 5432);
        assert!(resolver.is_available().await);
    }

    #[tokio::test]
    async fn test_direct_tcp_resolver_from_config() {
        let config = ConnectionMethodConfig::DirectTcp {
            host: "localhost".to_string(),
            port: 5432,
        };

        let resolver = DirectTcpResolver::from_config(&config).unwrap();
        assert_eq!(resolver.host, "localhost");
        assert_eq!(resolver.port, 5432);
    }

    #[tokio::test]
    async fn test_direct_tcp_resolver_from_config_wrong_type() {
        let config = ConnectionMethodConfig::LocalFile {
            path: "/tmp/test.db".into(),
            read_only: true,
        };

        assert!(DirectTcpResolver::from_config(&config).is_none());
    }

    #[tokio::test]
    async fn test_direct_tcp_resolver_as_config() {
        let resolver = DirectTcpResolver::new("localhost", 5432);
        let config = resolver.as_config().unwrap();

        match config {
            ConnectionMethodConfig::DirectTcp { host, port } => {
                assert_eq!(host, "localhost");
                assert_eq!(port, 5432);
            }
            _ => panic!("Expected DirectTcp config"),
        }
    }
}
