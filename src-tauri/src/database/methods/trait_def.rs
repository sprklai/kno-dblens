//! Connection resolver trait definition.

use async_trait::async_trait;

use crate::database::error::DbError;
use super::{ResolvedConnection, ConnectionMethod as ConnectionMethodConfig};

/// Trait for connection resolvers that produce a usable endpoint.
///
/// This trait defines the interface for different connection methods.
/// Implementations handle the details of HOW to reach a database,
/// while database providers handle HOW to speak the database protocol.
///
/// # Naming Note
///
/// The trait is named `ConnectionResolver` to distinguish it from
/// `ConnectionMethod` enum, which represents the configuration format.
/// Resolvers are the implementations that actually do the work.
///
/// # Lifecycle
///
/// 1. Resolver is created from configuration
/// 2. `resolve()` is called to establish any necessary resources
/// 3. A `ResolvedConnection` is returned with the effective endpoint
/// 4. Optionally, a cleanup callback is provided to close resources
///
/// # Example
///
/// ```rust,ignore
/// use crate::database::methods::*;
///
/// struct DirectTcpResolver {
///     host: String,
///     port: u16,
/// }
///
/// #[async_trait]
/// impl ConnectionResolver for DirectTcpResolver {
///     async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
///         Ok(ResolvedConnection::new(ConnectionEndpoint::Tcp {
///             host: self.host.clone(),
///             port: self.port,
///         }))
///     }
///
///     fn name(&self) -> String {
///         format!("Direct TCP ({}:{})", self.host, self.port)
///     }
///
///     async fn is_available(&self) -> bool {
///         true // Always available
///     }
/// }
/// ```
#[async_trait]
pub trait ConnectionResolver: Send + Sync {
    /// Resolve the connection method to a concrete endpoint.
    ///
    /// This method may:
    /// - Establish SSH tunnels
    /// - Resolve hostnames
    /// - Validate file paths
    /// - Parse connection strings
    /// - Return cleanup callbacks for resource management
    ///
    /// # Returns
    ///
    /// A `ResolvedConnection` containing:
    /// - `endpoint`: The effective connection endpoint
    /// - `cleanup`: Optional callback to close resources
    async fn resolve(&self) -> Result<ResolvedConnection, DbError>;

    /// Get a display name for this connection resolver.
    ///
    /// This is used for logging and user interface display.
    fn name(&self) -> String;

    /// Test if this resolver is available/configured.
    ///
    /// This can be used to validate configuration before attempting
    /// to establish a connection. For example, an SSH tunnel resolver
    /// might test SSH authentication without creating a tunnel.
    ///
    /// # Default Implementation
    ///
    /// By default, returns `true` (assumes availability).
    async fn is_available(&self) -> bool {
        true
    }

    /// Get the configuration for this resolver.
    ///
    /// This allows recreating the resolver from its configuration,
    /// useful for serialization and testing.
    ///
    /// # Default Implementation
    ///
    /// By default, returns `None`.
    fn as_config(&self) -> Option<ConnectionMethodConfig> {
        None
    }
}

/// Factory for creating connection resolver instances from configuration.
///
/// This trait allows different connection resolver types to be created
/// from a unified configuration enum.
pub trait ConnectionResolverFactory: Send + Sync {
    /// Create a connection resolver from configuration.
    ///
    /// # Errors
    ///
    /// Returns `DbError` if the configuration is invalid or if
    /// the resolver cannot be created.
    fn create_from_config(
        config: &ConnectionMethodConfig,
    ) -> Result<Box<dyn ConnectionResolver>, DbError>
    where
        Self: Sized;

    /// Get the resolver name for configuration matching.
    fn resolver_name() -> &'static str
    where
        Self: Sized;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::methods::ConnectionEndpoint;

    // Mock connection resolver for testing
    struct MockConnectionResolver {
        should_fail: bool,
        endpoint: ConnectionEndpoint,
    }

    #[async_trait]
    impl ConnectionResolver for MockConnectionResolver {
        async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
            if self.should_fail {
                Err(DbError::Config("Mock failure".to_string()))
            } else {
                Ok(ResolvedConnection::new(self.endpoint.clone()))
            }
        }

        fn name(&self) -> String {
            "Mock Resolver".to_string()
        }

        async fn is_available(&self) -> bool {
            !self.should_fail
        }
    }

    #[tokio::test]
    async fn test_connection_resolver_resolve_success() {
        let resolver = MockConnectionResolver {
            should_fail: false,
            endpoint: ConnectionEndpoint::Tcp {
                host: "localhost".to_string(),
                port: 5432,
            },
        };

        let result = resolver.resolve().await.unwrap();
        assert!(matches!(result.endpoint, ConnectionEndpoint::Tcp { .. }));
    }

    #[tokio::test]
    async fn test_connection_resolver_resolve_failure() {
        let resolver = MockConnectionResolver {
            should_fail: true,
            endpoint: ConnectionEndpoint::Tcp {
                host: "localhost".to_string(),
                port: 5432,
            },
        };

        let result = resolver.resolve().await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_connection_resolver_is_available() {
        let available = MockConnectionResolver {
            should_fail: false,
            endpoint: ConnectionEndpoint::Tcp {
                host: "localhost".to_string(),
                port: 5432,
            },
        };

        let unavailable = MockConnectionResolver {
            should_fail: true,
            endpoint: ConnectionEndpoint::Tcp {
                host: "localhost".to_string(),
                port: 5432,
            },
        };

        assert!(available.is_available().await);
        assert!(!unavailable.is_available().await);
    }
}
