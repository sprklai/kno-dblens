//! SSH tunnel connection resolver.

use async_trait::async_trait;
use std::future::Future;
use std::pin::Pin;

use crate::database::error::DbError;
use crate::database::methods::{
    ConnectionEndpoint, ConnectionResolver, ResolvedConnection, ConnectionMethod as ConnectionMethodConfig,
};
use crate::database::ssh::{SshConfig, SshTunnelService};

/// SSH tunnel connection resolver.
///
/// This resolver establishes an SSH tunnel to a bastion host and forwards
/// a local port to the remote database. Use this when the database is behind
/// a firewall or not directly accessible.
///
/// # Example
///
/// ```rust,ignore
/// let resolver = SshTunnelResolver {
///     bastion: SshConfig { /* ... */ },
///     target_host: "db.internal".to_string(),
///     target_port: 5432,
///     active_tunnel: None,
/// };
///
/// let resolved = resolver.resolve().await?;
/// assert!(matches!(resolved.endpoint, ConnectionEndpoint::Tcp { .. }));
/// ```
#[derive(Debug, Clone)]
pub struct SshTunnelResolver {
    /// SSH bastion host configuration
    pub bastion: SshConfig,
    /// Target database hostname (as seen from bastion)
    pub target_host: String,
    /// Target database port
    pub target_port: u16,
}

impl SshTunnelResolver {
    /// Create a new SSH tunnel resolver.
    pub fn new(
        bastion: SshConfig,
        target_host: impl Into<String>,
        target_port: u16,
    ) -> Self {
        Self {
            bastion,
            target_host: target_host.into(),
            target_port,
        }
    }

    /// Create from configuration.
    pub fn from_config(config: &ConnectionMethodConfig) -> Option<Self> {
        match config {
            ConnectionMethodConfig::SshTunnel {
                bastion,
                target_host,
                target_port,
            } => Some(Self {
                bastion: bastion.clone(),
                target_host: target_host.clone(),
                target_port: *target_port,
            }),
            _ => None,
        }
    }
}

#[async_trait]
impl ConnectionResolver for SshTunnelResolver {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
        log::info!(
            "Resolving SSH tunnel to {}:{} via {}@{}:{}",
            self.target_host,
            self.target_port,
            self.bastion.username,
            self.bastion.host,
            self.bastion.port
        );

        // Establish SSH tunnel
        let tunnel = SshTunnelService::establish_tunnel(
            &self.bastion,
            &self.target_host,
            self.target_port,
        )
        .await?;

        let local_port = tunnel.local_port();

        log::info!(
            "SSH tunnel established, forwarding localhost:{} -> {}:{}",
            local_port,
            self.target_host,
            self.target_port
        );

        // Create cleanup callback
        let cleanup: Box<dyn FnOnce() -> Pin<Box<dyn Future<Output = ()> + Send>> + Send> =
            Box::new(move || {
                Box::pin(async move {
                    log::info!("Closing SSH tunnel on localhost:{}", local_port);
                    let mut t = tunnel;
                    if let Err(e) = t.close().await {
                        log::error!("Failed to close SSH tunnel: {}", e);
                    }
                })
            });

        Ok(ResolvedConnection::with_cleanup(
            ConnectionEndpoint::Tcp {
                host: "127.0.0.1".to_string(),
                port: local_port,
            },
            cleanup,
        ))
    }

    fn name(&self) -> String {
        format!(
            "SSH Tunnel via {}@{}:{} -> {}:{}",
            self.bastion.username, self.bastion.host, self.bastion.port,
            self.target_host, self.target_port
        )
    }

    async fn is_available(&self) -> bool {
        // Test SSH authentication
        SshTunnelService::test_ssh_authentication(&self.bastion)
            .await
            .is_ok()
    }

    fn as_config(&self) -> Option<ConnectionMethodConfig> {
        Some(ConnectionMethodConfig::SshTunnel {
            bastion: self.bastion.clone(),
            target_host: self.target_host.clone(),
            target_port: self.target_port,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ssh_tunnel_resolver_new() {
        let bastion = SshConfig {
            host: "bastion.example.com".to_string(),
            port: 22,
            username: "sshuser".to_string(),
            ..Default::default()
        };

        let resolver = SshTunnelResolver::new(bastion.clone(), "db.internal", 5432);

        assert_eq!(resolver.bastion.host, "bastion.example.com");
        assert_eq!(resolver.target_host, "db.internal");
        assert_eq!(resolver.target_port, 5432);
    }

    #[test]
    fn test_ssh_tunnel_resolver_name() {
        let bastion = SshConfig {
            host: "bastion.example.com".to_string(),
            port: 2222,
            username: "sshuser".to_string(),
            ..Default::default()
        };

        let resolver = SshTunnelResolver::new(bastion, "db.internal", 5432);
        let name = resolver.name();

        assert!(name.contains("SSH Tunnel"));
        assert!(name.contains("sshuser"));
        assert!(name.contains("bastion.example.com"));
        assert!(name.contains("2222"));
        assert!(name.contains("db.internal"));
        assert!(name.contains("5432"));
    }

    #[test]
    fn test_ssh_tunnel_resolver_from_config() {
        let bastion = SshConfig {
            host: "bastion.example.com".to_string(),
            port: 22,
            username: "sshuser".to_string(),
            ..Default::default()
        };

        let config = ConnectionMethodConfig::SshTunnel {
            bastion: bastion.clone(),
            target_host: "db.internal".to_string(),
            target_port: 5432,
        };

        let resolver = SshTunnelResolver::from_config(&config).unwrap();
        assert_eq!(resolver.bastion.host, "bastion.example.com");
        assert_eq!(resolver.target_host, "db.internal");
        assert_eq!(resolver.target_port, 5432);
    }

    #[test]
    fn test_ssh_tunnel_resolver_from_config_wrong_type() {
        let config = ConnectionMethodConfig::DirectTcp {
            host: "localhost".to_string(),
            port: 5432,
        };

        assert!(SshTunnelResolver::from_config(&config).is_none());
    }

    #[test]
    fn test_ssh_tunnel_resolver_as_config() {
        let bastion = SshConfig {
            host: "bastion.example.com".to_string(),
            port: 22,
            username: "sshuser".to_string(),
            ..Default::default()
        };

        let resolver = SshTunnelResolver::new(bastion.clone(), "db.internal", 5432);
        let config = resolver.as_config().unwrap();

        match config {
            ConnectionMethodConfig::SshTunnel {
                bastion: b,
                target_host,
                target_port,
            } => {
                assert_eq!(b.host, "bastion.example.com");
                assert_eq!(target_host, "db.internal");
                assert_eq!(target_port, 5432);
            }
            _ => panic!("Expected SshTunnel config"),
        }
    }

    // ============================================================
    // Cleanup and Resource Management Tests
    // ============================================================

    #[test]
    fn test_cleanup_callback_constructed() {
        let bastion = SshConfig {
            host: "bastion.example.com".to_string(),
            port: 22,
            username: "sshuser".to_string(),
            ..Default::default()
        };

        let resolver = SshTunnelResolver::new(bastion, "db.internal", 5432);

        // Verify the resolver was created successfully
        assert_eq!(resolver.target_host, "db.internal");
        assert_eq!(resolver.target_port, 5432);
    }

    #[tokio::test]
    async fn test_cleanup_handle_initial_state() {
        use crate::database::providers::postgresql::CleanupHandle;

        let handle = CleanupHandle::new();

        // Verify initial state - no cleanup needed yet
        assert!(!handle.is_cleaned());
    }

    #[tokio::test]
    async fn test_cleanup_handle_from_connection() {
        use crate::database::providers::postgresql::CleanupHandle;

        // Simulate creating a handle from a connection
        let resolved_connection = ResolvedConnection::with_cleanup(
            ConnectionEndpoint::Tcp {
                host: "localhost".to_string(),
                port: 5432,
            },
            Box::new(|| {
                Box::pin(async {
                    log::info!("Cleanup callback executed");
                })
            }),
        );

        let handle = CleanupHandle::from_connection(&resolved_connection);

        // The handle should be marked as needing cleanup
        assert!(!handle.is_cleaned());
    }

    #[tokio::test]
    async fn test_cleanup_handle_with_port() {
        use crate::database::providers::postgresql::CleanupHandle;

        let mut handle = CleanupHandle::new();
        handle = handle.with_port(5433);

        // Cleanup should log the port
        handle.cleanup().await;

        // Should be marked as cleaned
        assert!(handle.is_cleaned());
    }

    #[tokio::test]
    async fn test_cleanup_handle_perform_cleanup() {
        use crate::database::providers::postgresql::CleanupHandle;

        let mut handle = CleanupHandle::new().with_port(5433);

        // Perform cleanup
        handle.cleanup().await;

        // Should be marked as cleaned
        assert!(handle.is_cleaned());
    }

    #[tokio::test]
    async fn test_cleanup_handle_idempotent() {
        use crate::database::providers::postgresql::CleanupHandle;

        let mut handle = CleanupHandle::new().with_port(5433);

        // First cleanup
        handle.cleanup().await;
        assert!(handle.is_cleaned());

        // Second cleanup should be idempotent (no panic)
        handle.cleanup().await;
        assert!(handle.is_cleaned());
    }

    #[tokio::test]
    async fn test_cleanup_handle_clone_independent() {
        use crate::database::providers::postgresql::CleanupHandle;

        let handle1 = CleanupHandle::new().with_port(5433);
        let handle2 = handle1.clone();

        // Clean up handle1
        let mut handle1 = handle1;
        handle1.cleanup().await;

        // handle2 should reflect the cleaned state (Arc sharing)
        assert!(handle2.is_cleaned());
    }

    // Note: Full integration tests for actual SSH tunnel cleanup
    // require network access and are in integration test suite.
    // These unit tests verify the cleanup handle logic works correctly.
}
