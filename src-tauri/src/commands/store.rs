//! Tauri commands for tauri-plugin-store operations.
//!
//! This module provides commands for caching schema metadata using
//! the tauri-plugin-store plugin, enabling offline-first capabilities.

use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri_plugin_store::StoreExt;

/// Store key prefix for schema cache entries
const SCHEMA_CACHE_PREFIX: &str = "schema:";

/// Store key suffix for stale flag
const STALE_FLAG_SUFFIX: &str = ":stale";

/// Schema cache entry containing the snapshot and metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaCacheEntry {
    /// Workspace ID for this cache entry
    pub workspace_id: String,
    /// Fingerprint of the schema (hash of schema structure)
    pub fingerprint: String,
    /// Unix timestamp when this cache was created
    pub cached_at: u64,
    /// The actual schema snapshot data (JSON string of SchemaSnapshot from commands/schema.rs)
    pub schema: SchemaCacheData,
    /// Metadata about this cache entry
    pub metadata: SchemaCacheMetadata,
}

/// Schema snapshot data for caching (simplified version for JSON serialization)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaCacheData {
    /// List of tables
    pub tables: Vec<TableCacheData>,
    /// All relationships
    pub relationships: Vec<RelationshipCacheData>,
    /// Database type
    pub database_type: String,
}

/// Simplified table data for caching
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TableCacheData {
    /// Table name
    pub name: String,
    /// Schema name (if applicable)
    pub schema: Option<String>,
    /// Table type
    pub table_type: String,
    /// Column count
    pub column_count: usize,
}

/// Simplified relationship data for caching
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelationshipCacheData {
    /// Source table name
    pub from_table: String,
    /// Source column name
    pub from_column: String,
    /// Target table name
    pub to_table: String,
    /// Target column name
    pub to_column: String,
    /// Whether this is an explicit foreign key
    pub is_explicit: bool,
}

/// Metadata about a cached schema entry
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaCacheMetadata {
    /// Number of tables in the schema
    pub table_count: usize,
    /// Number of relationships in the schema
    pub relationship_count: usize,
    /// Database type (SQLite, PostgreSQL, MySQL)
    pub database_type: String,
    /// Unix timestamp of last connection (if available)
    pub last_connected_at: Option<u64>,
}

/// Get the store file path/name for debugging purposes
#[tauri::command]
pub async fn get_store_command(_app: AppHandle) -> Result<String, String> {
    // Return the store path for debugging
    // The actual store file is managed by tauri-plugin-store
    Ok("schema_cache.json".to_string())
}

/// Cache schema metadata for a workspace
#[tauri::command]
pub async fn cache_schema_command(
    workspace_id: String,
    schema: SchemaCacheData,
    fingerprint: String,
    app: AppHandle,
) -> Result<(), String> {
    let store = app
        .store("schema_cache.json")
        .map_err(|e| format!("Failed to get store: {}", e))?;

    // Get current timestamp
    let cached_at = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| format!("Failed to get timestamp: {}", e))?
        .as_secs();

    // Build cache key
    let cache_key = format!("{}{}", SCHEMA_CACHE_PREFIX, workspace_id);

    // Create metadata
    let metadata = SchemaCacheMetadata {
        table_count: schema.tables.len(),
        relationship_count: schema.relationships.len(),
        database_type: schema.database_type.clone(),
        last_connected_at: Some(cached_at),
    };

    // Create cache entry
    let entry = SchemaCacheEntry {
        workspace_id: workspace_id.clone(),
        fingerprint,
        cached_at,
        schema,
        metadata,
    };

    // Serialize and store
    let json_value =
        serde_json::to_value(entry).map_err(|e| format!("Failed to serialize cache entry: {}", e))?;

    store.set(cache_key.clone(), json_value);

    // Clear stale flag if exists
    let stale_key = format!("{}{}{}", SCHEMA_CACHE_PREFIX, workspace_id, STALE_FLAG_SUFFIX);
    let _ = store.delete(&stale_key);

    // Persist the store
    store.save().map_err(|e| format!("Failed to persist store: {}", e))?;

    Ok(())
}

/// Retrieve cached schema for a workspace
#[tauri::command]
pub async fn get_cached_schema_command(
    workspace_id: String,
    app: AppHandle,
) -> Result<Option<SchemaCacheEntry>, String> {
    let store = app
        .store("schema_cache.json")
        .map_err(|e| format!("Failed to get store: {}", e))?;

    let cache_key = format!("{}{}", SCHEMA_CACHE_PREFIX, workspace_id);

    // Try to get the cached entry
    let value = store.get(&cache_key);

    match value {
        Some(json_value) => {
            let entry: SchemaCacheEntry = serde_json::from_value(json_value)
                .map_err(|e| format!("Failed to deserialize cache entry: {}", e))?;
            Ok(Some(entry))
        }
        None => Ok(None),
    }
}

/// Mark cached schema as stale (schema may have changed)
#[tauri::command]
pub async fn invalidate_schema_command(
    workspace_id: String,
    app: AppHandle,
) -> Result<(), String> {
    let store = app
        .store("schema_cache.json")
        .map_err(|e| format!("Failed to get store: {}", e))?;

    let stale_key = format!("{}{}{}", SCHEMA_CACHE_PREFIX, workspace_id, STALE_FLAG_SUFFIX);

    // Set stale flag to true
    store.set(stale_key.clone(), true);

    // Persist the store
    store.save().map_err(|e| format!("Failed to persist store: {}", e))?;

    Ok(())
}

/// Check if cached schema is marked as stale
#[tauri::command]
pub async fn is_schema_stale_command(
    workspace_id: String,
    app: AppHandle,
) -> Result<bool, String> {
    let store = app
        .store("schema_cache.json")
        .map_err(|e| format!("Failed to get store: {}", e))?;

    let stale_key = format!("{}{}{}", SCHEMA_CACHE_PREFIX, workspace_id, STALE_FLAG_SUFFIX);

    // Check if stale flag exists and is true
    match store.get(&stale_key) {
        Some(value) => {
            let is_stale: bool = serde_json::from_value(value)
                .unwrap_or(false);
            Ok(is_stale)
        }
        None => Ok(false),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cache_key_format() {
        let workspace_id = "test-workspace-123";
        let cache_key = format!("{}{}", SCHEMA_CACHE_PREFIX, workspace_id);
        assert_eq!(cache_key, "schema:test-workspace-123");
    }

    #[test]
    fn test_stale_key_format() {
        let workspace_id = "test-workspace-123";
        let stale_key = format!("{}{}{}", SCHEMA_CACHE_PREFIX, workspace_id, STALE_FLAG_SUFFIX);
        assert_eq!(stale_key, "schema:test-workspace-123:stale");
    }

    #[test]
    fn test_schema_cache_entry_serialization() {
        let entry = SchemaCacheEntry {
            workspace_id: "test-id".to_string(),
            fingerprint: "abc123".to_string(),
            cached_at: 1234567890,
            schema: SchemaCacheData {
                tables: vec![],
                relationships: vec![],
                database_type: "SQLite".to_string(),
            },
            metadata: SchemaCacheMetadata {
                table_count: 0,
                relationship_count: 0,
                database_type: "SQLite".to_string(),
                last_connected_at: Some(1234567890),
            },
        };

        let json = serde_json::to_string(&entry).unwrap();
        assert!(json.contains("workspaceId"));
        assert!(json.contains("fingerprint"));
        assert!(json.contains("cachedAt"));
    }
}
