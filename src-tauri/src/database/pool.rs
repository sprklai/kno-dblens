//! Connection pool management for database providers.

use std::sync::Arc;
use tokio::sync::RwLock;

use super::config::ConnectionConfig;
use super::error::DbError;
use super::metadata::DatabaseType;
use super::provider::{DatabaseProvider, DbResult};

/// Manages database provider instances with connection pooling.
///
/// This struct provides a thread-safe wrapper around database providers,
/// managing their lifecycle and ensuring proper resource cleanup.
pub struct ProviderPool {
    /// The underlying database provider
    provider: Arc<RwLock<Box<dyn DatabaseProvider>>>,
    /// Configuration used to create this provider
    config: ConnectionConfig,
}

impl ProviderPool {
    /// Create a new provider pool with the given provider and configuration.
    pub fn new(provider: Box<dyn DatabaseProvider>, config: ConnectionConfig) -> Self {
        Self {
            provider: Arc::new(RwLock::new(provider)),
            config,
        }
    }

    /// Get a reference to the provider for read operations.
    pub async fn provider(&self) -> tokio::sync::RwLockReadGuard<'_, Box<dyn DatabaseProvider>> {
        self.provider.read().await
    }

    /// Get a mutable reference to the provider for write operations.
    pub async fn provider_mut(
        &self,
    ) -> tokio::sync::RwLockWriteGuard<'_, Box<dyn DatabaseProvider>> {
        self.provider.write().await
    }

    /// Get the configuration used by this provider.
    pub fn config(&self) -> &ConnectionConfig {
        &self.config
    }

    /// Get the database type.
    pub async fn database_type(&self) -> DatabaseType {
        self.provider.read().await.provider_type()
    }

    /// Test the connection.
    pub async fn test_connection(&self) -> DbResult<bool> {
        self.provider.read().await.test_connection().await
    }

    /// Disconnect and clean up resources.
    pub async fn disconnect(&self) -> DbResult<()> {
        self.provider.write().await.disconnect().await
    }
}

impl Clone for ProviderPool {
    fn clone(&self) -> Self {
        Self {
            provider: Arc::clone(&self.provider),
            config: self.config.clone(),
        }
    }
}
