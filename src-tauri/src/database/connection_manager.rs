//! Connection manager for reusing database providers.
//!
//! This module provides a centralized way to manage database connections,
//! caching providers by workspace ID to avoid creating multiple connections
//! for the same database.

use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::sync::RwLock;

use crate::database::config::ConnectionConfig;
use crate::database::provider::{DatabaseProvider, DbResult};
use crate::database::providers::ProviderFactory;

/// Compute a hash of the connection config for cache invalidation
fn hash_config(config: &ConnectionConfig) -> u64 {
    let serialized = serde_json::to_string(config).unwrap_or_default();
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    serialized.hash(&mut hasher);
    hasher.finish()
}

/// Default maximum age for a cached connection before it's eligible for eviction
const MAX_CONNECTION_AGE: Duration = Duration::from_secs(300); // 5 minutes

/// Default interval for cleaning up stale connections
const CLEANUP_INTERVAL: Duration = Duration::from_secs(60); // 1 minute

/// Cached provider with metadata
struct CachedProvider {
    /// The actual provider instance
    provider: Arc<dyn DatabaseProvider>,
    /// Hash of the connection config used to create this provider
    config_hash: u64,
    /// When this provider was created
    created_at: Instant,
    /// When this provider was last accessed
    last_accessed: Instant,
}

impl CachedProvider {
    fn new(provider: Arc<dyn DatabaseProvider>, config_hash: u64) -> Self {
        let now = Instant::now();
        Self {
            provider,
            config_hash,
            created_at: now,
            last_accessed: now,
        }
    }

    fn update_access(&mut self) {
        self.last_accessed = Instant::now();
    }

    fn age(&self) -> Duration {
        self.created_at.elapsed()
    }

    fn idle_time(&self) -> Duration {
        self.last_accessed.elapsed()
    }
}

/// Connection manager that caches database providers
pub struct ConnectionManager {
    /// Cached providers by workspace ID
    providers: RwLock<HashMap<String, CachedProvider>>,
}

impl ConnectionManager {
    /// Create a new connection manager
    pub fn new() -> Self {
        Self {
            providers: RwLock::new(HashMap::new()),
        }
    }

    /// Get or create a provider for the given workspace ID and connection config
    ///
    /// This method will return a cached provider if one exists and is still valid
    /// (i.e., the connection config hasn't changed).
    /// Otherwise, it will create a new provider and cache it.
    pub async fn get_provider(
        &self,
        workspace_id: &str,
        config: ConnectionConfig,
    ) -> DbResult<Arc<dyn DatabaseProvider>> {
        let mut providers = self.providers.write().await;
        let config_hash = hash_config(&config);

        // Check if we have a cached provider for this workspace
        if let Some(cached) = providers.get_mut(workspace_id) {
            // Check if the config has changed
            if cached.config_hash == config_hash {
                // Config unchanged - reuse cached provider
                cached.update_access();

                log::debug!(
                    "Reusing cached provider for workspace: {} (age: {:?}, idle: {:?})",
                    workspace_id,
                    cached.age(),
                    cached.idle_time()
                );

                return Ok(cached.provider.clone());
            } else {
                // Config changed - remove stale provider
                log::info!(
                    "Config changed for workspace: {}, creating new provider",
                    workspace_id
                );
                providers.remove(workspace_id);
            }
        }

        // Create a new provider
        log::info!("Creating new provider for workspace: {}", workspace_id);
        let provider = ProviderFactory::create(config).await?;

        // Cache the provider with config hash
        providers.insert(
            workspace_id.to_string(),
            CachedProvider::new(provider.clone(), config_hash),
        );

        Ok(provider)
    }

    /// Remove a provider from the cache (e.g., when a workspace is deleted)
    pub async fn remove_provider(&self, workspace_id: &str) {
        let mut providers = self.providers.write().await;
        if providers.remove(workspace_id).is_some() {
            log::info!("Removed cached provider for workspace: {}", workspace_id);
        }
    }

    /// Clean up stale connections that haven't been used recently
    pub async fn cleanup_stale(&self) {
        let mut providers = self.providers.write().await;
        let mut to_remove = Vec::new();

        for (workspace_id, cached) in providers.iter() {
            // Remove if idle for longer than max age
            if cached.idle_time() > MAX_CONNECTION_AGE {
                to_remove.push(workspace_id.clone());
            }
        }

        for workspace_id in to_remove {
            providers.remove(&workspace_id);
            log::info!("Cleaned up stale provider for workspace: {}", workspace_id);
        }

        let remaining = providers.len();
        if remaining > 0 {
            log::debug!("Connection cleanup complete. {} providers cached", remaining);
        }
    }

    /// Get the number of cached providers
    pub async fn cached_count(&self) -> usize {
        self.providers.read().await.len()
    }

    /// Clear all cached providers (useful for testing or shutdown)
    pub async fn clear_all(&self) {
        let mut providers = self.providers.write().await;
        let count = providers.len();
        providers.clear();
        log::info!("Cleared {} cached providers", count);
    }

    /// Start a background task to periodically clean up stale connections
    pub fn start_cleanup_task(manager: Arc<Self>) -> tokio::task::JoinHandle<()> {
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(CLEANUP_INTERVAL);
            loop {
                interval.tick().await;
                manager.cleanup_stale().await;
            }
        })
    }
}

impl Default for ConnectionManager {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::config::SQLiteConfig;
    use std::path::PathBuf;

    #[tokio::test]
    async fn test_connection_manager_caching() {
        let manager = ConnectionManager::new();

        // Create a test config
        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from(":memory:"),
            read_only: true,
        });

        // Get provider twice for the same workspace
        let provider1 = manager
            .get_provider("test-workspace", config.clone())
            .await
            .unwrap();

        let provider2 = manager
            .get_provider("test-workspace", config)
            .await
            .unwrap();

        // Should return the same provider (same Arc reference)
        assert!(Arc::ptr_eq(&provider1, &provider2));

        // Should have 1 cached provider
        assert_eq!(manager.cached_count().await, 1);
    }

    #[tokio::test]
    async fn test_connection_manager_remove() {
        let manager = ConnectionManager::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from(":memory:"),
            read_only: true,
        });

        // Get provider
        manager.get_provider("test-workspace", config).await.unwrap();

        // Should have 1 cached provider
        assert_eq!(manager.cached_count().await, 1);

        // Remove provider
        manager.remove_provider("test-workspace").await;

        // Should have 0 cached providers
        assert_eq!(manager.cached_count().await, 0);
    }

    #[tokio::test]
    async fn test_connection_manager_clear() {
        let manager = ConnectionManager::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from(":memory:"),
            read_only: true,
        });

        // Get providers for multiple workspaces
        manager.get_provider("ws1", config.clone()).await.unwrap();
        manager.get_provider("ws2", config.clone()).await.unwrap();
        manager.get_provider("ws3", config).await.unwrap();

        // Should have 3 cached providers
        assert_eq!(manager.cached_count().await, 3);

        // Clear all
        manager.clear_all().await;

        // Should have 0 cached providers
        assert_eq!(manager.cached_count().await, 0);
    }
}
