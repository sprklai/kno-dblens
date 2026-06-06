//! Explanation Cache
//!
//! This module provides a two-tier caching system for AI-generated explanations:
//! - In-memory LRU cache for fast access
//! - Persistent storage via KnowledgeStore for durability

use lru::LruCache;
use serde::{Deserialize, Serialize};
use std::num::NonZeroUsize;
use std::sync::{Arc, Mutex};

use crate::database::error::DbError;
use crate::services::knowledge_store::{ExplanationData, KnowledgeStore};

/// Cache statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheStats {
    /// Number of cache hits
    pub hits: u64,
    /// Number of cache misses
    pub misses: u64,
    /// Current cache size (number of entries)
    pub size: usize,
    /// Maximum cache size
    pub max_size: usize,
    /// Hit rate (hits / (hits + misses))
    pub hit_rate: f64,
}

impl CacheStats {
    fn new(max_size: usize) -> Self {
        Self {
            hits: 0,
            misses: 0,
            size: 0,
            max_size,
            hit_rate: 0.0,
        }
    }

    fn record_hit(&mut self) {
        self.hits += 1;
        self.update_hit_rate();
    }

    fn record_miss(&mut self) {
        self.misses += 1;
        self.update_hit_rate();
    }

    fn update_hit_rate(&mut self) {
        let total = self.hits + self.misses;
        if total > 0 {
            self.hit_rate = self.hits as f64 / total as f64;
        }
    }
}

/// Two-tier explanation cache
///
/// This cache provides:
/// - Fast in-memory LRU cache for frequently accessed explanations
/// - Persistent storage via KnowledgeStore for durability
/// - Automatic cache invalidation based on schema fingerprints
/// - Cache statistics tracking
pub struct ExplanationCache {
    /// In-memory LRU cache
    /// Key format: "workspace_id:entity_id:fingerprint"
    memory_cache: Arc<Mutex<LruCache<String, ExplanationData>>>,
    /// Persistent storage backend
    knowledge_store: Arc<KnowledgeStore>,
    /// Cache statistics
    stats: Arc<Mutex<CacheStats>>,
}

impl ExplanationCache {
    /// Create a new explanation cache
    ///
    /// # Arguments
    ///
    /// * `knowledge_store` - Backend for persistent storage
    /// * `max_size` - Maximum number of entries in memory cache (default: 1000)
    pub fn new(knowledge_store: Arc<KnowledgeStore>, max_size: Option<usize>) -> Self {
        let size = max_size.unwrap_or(1000);
        let capacity = NonZeroUsize::new(size).unwrap_or(NonZeroUsize::new(1000).unwrap());

        Self {
            memory_cache: Arc::new(Mutex::new(LruCache::new(capacity))),
            knowledge_store,
            stats: Arc::new(Mutex::new(CacheStats::new(size))),
        }
    }

    /// Generate cache key
    fn cache_key(workspace_id: &str, entity_id: &str, fingerprint: &str) -> String {
        format!("{}:{}:{}", workspace_id, entity_id, fingerprint)
    }

    /// Get an explanation from cache
    ///
    /// This method:
    /// 1. Checks the in-memory cache first
    /// 2. If not found, checks the persistent store
    /// 3. If found in persistent store, adds to memory cache
    /// 4. Updates cache statistics
    ///
    /// # Arguments
    ///
    /// * `workspace_id` - Workspace ID
    /// * `entity_id` - Entity ID (e.g., "table:users")
    /// * `fingerprint` - Schema fingerprint for validation
    ///
    /// # Returns
    ///
    /// `Some(ExplanationData)` if found and fingerprint matches, `None` otherwise
    pub fn get(
        &self,
        workspace_id: &str,
        entity_id: &str,
        fingerprint: &str,
    ) -> Result<Option<ExplanationData>, DbError> {
        let key = Self::cache_key(workspace_id, entity_id, fingerprint);

        // Check memory cache first
        {
            let mut cache = self.memory_cache.lock().unwrap();
            if let Some(data) = cache.get(&key) {
                // Memory cache hit
                let mut stats = self.stats.lock().unwrap();
                stats.record_hit();
                return Ok(Some(data.clone()));
            }
        }

        // Check persistent store
        if let Some(data) =
            self.knowledge_store
                .get_explanation(workspace_id, entity_id, fingerprint)?
        {
            // Persistent store hit - add to memory cache
            {
                let mut cache = self.memory_cache.lock().unwrap();
                cache.put(key, data.clone());

                let mut stats = self.stats.lock().unwrap();
                stats.size = cache.len();
                stats.record_hit();
            }
            Ok(Some(data))
        } else {
            // Cache miss
            let mut stats = self.stats.lock().unwrap();
            stats.record_miss();
            Ok(None)
        }
    }

    /// Store an explanation in cache
    ///
    /// This method stores the explanation in both:
    /// - In-memory cache for fast access
    /// - Persistent store for durability
    ///
    /// # Arguments
    ///
    /// * `workspace_id` - Workspace ID
    /// * `explanation` - Explanation data to store
    pub fn put(&self, workspace_id: &str, explanation: ExplanationData) -> Result<(), DbError> {
        let key = Self::cache_key(
            workspace_id,
            &explanation.entity_id,
            &explanation.fingerprint,
        );

        // Store in memory cache
        {
            let mut cache = self.memory_cache.lock().unwrap();
            cache.put(key, explanation.clone());

            let mut stats = self.stats.lock().unwrap();
            stats.size = cache.len();
        }

        // Store in persistent store
        self.knowledge_store
            .save_explanation(workspace_id, explanation)?;

        Ok(())
    }

    /// Invalidate cache entries matching a fingerprint
    ///
    /// This method:
    /// 1. Clears matching entries from memory cache
    /// 2. Invalidates entries in persistent store
    ///
    /// # Arguments
    ///
    /// * `workspace_id` - Workspace ID
    /// * `old_fingerprint` - Fingerprint to invalidate
    ///
    /// # Returns
    ///
    /// Number of entries invalidated in persistent store
    pub fn invalidate(&self, workspace_id: &str, old_fingerprint: &str) -> Result<usize, DbError> {
        // Clear from memory cache
        {
            let mut cache = self.memory_cache.lock().unwrap();
            let keys_to_remove: Vec<String> = cache
                .iter()
                .filter(|(k, _)| k.ends_with(&format!(":{}", old_fingerprint)))
                .map(|(k, _)| k.clone())
                .collect();

            for key in keys_to_remove {
                cache.pop(&key);
            }

            let mut stats = self.stats.lock().unwrap();
            stats.size = cache.len();
        }

        // Invalidate in persistent store
        self.knowledge_store
            .invalidate_by_fingerprint(workspace_id, old_fingerprint)
    }

    /// Clear all cache entries for a workspace
    ///
    /// # Arguments
    ///
    /// * `workspace_id` - Workspace ID
    ///
    /// # Returns
    ///
    /// Number of entries cleared from persistent store
    pub fn clear(&self, workspace_id: &str) -> Result<usize, DbError> {
        // Clear from memory cache
        {
            let mut cache = self.memory_cache.lock().unwrap();
            let keys_to_remove: Vec<String> = cache
                .iter()
                .filter(|(k, _)| k.starts_with(&format!("{}:", workspace_id)))
                .map(|(k, _)| k.clone())
                .collect();

            for key in keys_to_remove {
                cache.pop(&key);
            }

            let mut stats = self.stats.lock().unwrap();
            stats.size = cache.len();
        }

        // Clear from persistent store
        self.knowledge_store.clear_workspace_cache(workspace_id)
    }

    /// Get cache statistics
    pub fn stats(&self) -> CacheStats {
        let stats = self.stats.lock().unwrap();
        stats.clone()
    }

    /// Reset cache statistics
    pub fn reset_stats(&self) {
        let mut stats = self.stats.lock().unwrap();
        let max_size = stats.max_size;
        *stats = CacheStats::new(max_size);

        let cache = self.memory_cache.lock().unwrap();
        stats.size = cache.len();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::DbPool;
    use crate::database::models::workspace::NewWorkspace;
    use crate::database::schema::workspaces;
    use crate::services::knowledge_store::EntityType;
    use chrono::Utc;
    use diesel::prelude::*;
    use diesel_migrations::MigrationHarness;
    use uuid::Uuid;

    fn setup_test_pool() -> DbPool {
        let manager = diesel::r2d2::ConnectionManager::<diesel::SqliteConnection>::new(":memory:");
        let pool = diesel::r2d2::Pool::builder()
            .max_size(1)
            .build(manager)
            .expect("Failed to create pool");

        let mut conn = pool.get().expect("Failed to get connection");
        conn.run_pending_migrations(crate::database::MIGRATIONS)
            .expect("Failed to run migrations");

        pool
    }

    fn create_test_workspace(pool: &DbPool) -> String {
        let workspace_id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        let new_workspace = NewWorkspace {
            id: workspace_id.clone(),
            name: "Test Workspace".to_string(),
            database_type: "sqlite".to_string(),
            connection_config: ":memory:".to_string(),
            created_at: now.clone(),
            last_accessed: now,
            database_summary: None,
            llm_provider_id: None,
            llm_model_id: None,
        };

        let mut conn = pool.get().unwrap();
        diesel::insert_into(workspaces::table)
            .values(&new_workspace)
            .execute(&mut conn)
            .unwrap();

        workspace_id
    }

    fn create_test_explanation(entity_id: &str, fingerprint: &str) -> ExplanationData {
        ExplanationData {
            id: Uuid::new_v4().to_string(),
            entity_type: EntityType::Table,
            entity_id: entity_id.to_string(),
            explanation: "Test explanation".to_string(),
            evidence: Some(vec!["evidence1".to_string()]),
            confidence: Some(0.9),
            fingerprint: fingerprint.to_string(),
            created_at: Utc::now().to_rfc3339(),
        }
    }

    #[test]
    fn test_cache_put_and_get() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let knowledge_store = Arc::new(KnowledgeStore::new(pool));
        let cache = ExplanationCache::new(knowledge_store, Some(100));

        let explanation = create_test_explanation("table:users", "fp1");

        // Put in cache
        cache.put(&workspace_id, explanation.clone()).unwrap();

        // Get from cache (should be memory hit)
        let result = cache.get(&workspace_id, "table:users", "fp1").unwrap();
        assert!(result.is_some());
        assert_eq!(result.unwrap().explanation, "Test explanation");

        // Check stats
        let stats = cache.stats();
        assert_eq!(stats.hits, 1);
        assert_eq!(stats.misses, 0);
        assert_eq!(stats.size, 1);
    }

    #[test]
    fn test_cache_miss() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let knowledge_store = Arc::new(KnowledgeStore::new(pool));
        let cache = ExplanationCache::new(knowledge_store, Some(100));

        // Get non-existent entry
        let result = cache
            .get(&workspace_id, "table:nonexistent", "fp1")
            .unwrap();
        assert!(result.is_none());

        // Check stats
        let stats = cache.stats();
        assert_eq!(stats.hits, 0);
        assert_eq!(stats.misses, 1);
    }

    #[test]
    fn test_cache_persistent_fallback() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let knowledge_store = Arc::new(KnowledgeStore::new(pool));

        // Store directly in knowledge store
        let explanation = create_test_explanation("table:posts", "fp2");
        knowledge_store
            .save_explanation(&workspace_id, explanation.clone())
            .unwrap();

        // Create new cache (empty memory cache)
        let cache = ExplanationCache::new(knowledge_store, Some(100));

        // Get should find it in persistent store and add to memory
        let result = cache.get(&workspace_id, "table:posts", "fp2").unwrap();
        assert!(result.is_some());

        // Second get should be memory hit
        let result2 = cache.get(&workspace_id, "table:posts", "fp2").unwrap();
        assert!(result2.is_some());

        let stats = cache.stats();
        assert_eq!(stats.hits, 2);
        assert_eq!(stats.misses, 0);
        assert_eq!(stats.size, 1);
    }

    #[test]
    fn test_cache_invalidate() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let knowledge_store = Arc::new(KnowledgeStore::new(pool));
        let cache = ExplanationCache::new(knowledge_store, Some(100));

        // Add multiple entries with same fingerprint
        let exp1 = create_test_explanation("table:users", "fp1");
        let exp2 = create_test_explanation("table:posts", "fp1");
        cache.put(&workspace_id, exp1).unwrap();
        cache.put(&workspace_id, exp2).unwrap();

        // Invalidate by fingerprint
        let count = cache.invalidate(&workspace_id, "fp1").unwrap();
        assert_eq!(count, 2);

        // Entries should be gone
        let result1 = cache.get(&workspace_id, "table:users", "fp1").unwrap();
        assert!(result1.is_none());

        let result2 = cache.get(&workspace_id, "table:posts", "fp1").unwrap();
        assert!(result2.is_none());
    }

    #[test]
    fn test_cache_clear() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let knowledge_store = Arc::new(KnowledgeStore::new(pool));
        let cache = ExplanationCache::new(knowledge_store, Some(100));

        // Add multiple entries
        let exp1 = create_test_explanation("table:users", "fp1");
        let exp2 = create_test_explanation("table:posts", "fp2");
        cache.put(&workspace_id, exp1).unwrap();
        cache.put(&workspace_id, exp2).unwrap();

        // Clear all
        let count = cache.clear(&workspace_id).unwrap();
        assert_eq!(count, 2);

        // All entries should be gone
        let result1 = cache.get(&workspace_id, "table:users", "fp1").unwrap();
        assert!(result1.is_none());

        let result2 = cache.get(&workspace_id, "table:posts", "fp2").unwrap();
        assert!(result2.is_none());

        let stats = cache.stats();
        assert_eq!(stats.size, 0);
    }

    #[test]
    fn test_cache_stats() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let knowledge_store = Arc::new(KnowledgeStore::new(pool));
        let cache = ExplanationCache::new(knowledge_store, Some(100));

        let explanation = create_test_explanation("table:users", "fp1");
        cache.put(&workspace_id, explanation).unwrap();

        // 2 hits, 1 miss
        cache.get(&workspace_id, "table:users", "fp1").unwrap();
        cache.get(&workspace_id, "table:users", "fp1").unwrap();
        cache
            .get(&workspace_id, "table:nonexistent", "fp1")
            .unwrap();

        let stats = cache.stats();
        assert_eq!(stats.hits, 2);
        assert_eq!(stats.misses, 1);
        assert_eq!(stats.size, 1);
        assert_eq!(stats.max_size, 100);
        assert!((stats.hit_rate - 0.666).abs() < 0.01); // 2/3 ≈ 0.666
    }

    #[test]
    fn test_cache_lru_eviction() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let knowledge_store = Arc::new(KnowledgeStore::new(pool));
        let cache = ExplanationCache::new(knowledge_store, Some(2)); // Small cache

        // Add 3 entries (should evict oldest)
        let exp1 = create_test_explanation("table:users", "fp1");
        let exp2 = create_test_explanation("table:posts", "fp1");
        let exp3 = create_test_explanation("table:comments", "fp1");

        cache.put(&workspace_id, exp1).unwrap();
        cache.put(&workspace_id, exp2).unwrap();
        cache.put(&workspace_id, exp3).unwrap();

        let stats = cache.stats();
        assert_eq!(stats.size, 2); // Only 2 in memory

        // First entry should be evicted from memory but still in persistent store
        let result = cache.get(&workspace_id, "table:users", "fp1").unwrap();
        assert!(result.is_some()); // Found in persistent store
    }

    #[test]
    fn test_reset_stats() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let knowledge_store = Arc::new(KnowledgeStore::new(pool));
        let cache = ExplanationCache::new(knowledge_store, Some(100));

        let explanation = create_test_explanation("table:users", "fp1");
        cache.put(&workspace_id, explanation).unwrap();
        cache.get(&workspace_id, "table:users", "fp1").unwrap();

        // Reset stats
        cache.reset_stats();

        let stats = cache.stats();
        assert_eq!(stats.hits, 0);
        assert_eq!(stats.misses, 0);
        assert_eq!(stats.size, 1); // Size should reflect current cache
    }
}
