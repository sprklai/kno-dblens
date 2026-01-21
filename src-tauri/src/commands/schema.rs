use serde::{Deserialize, Serialize};
use tauri::State;

use crate::database::metadata::{
    ColumnMetadata, IndexMetadata, RelationshipMetadata, TableMetadata, TableStats,
};
use crate::database::DbPool;
use crate::services::introspection::IntrospectionService;
use crate::services::workspace::WorkspaceManager;

/// Complete schema snapshot response
#[derive(Debug, Serialize)]
pub struct SchemaSnapshot {
    pub tables: Vec<TableMetadata>,
    pub columns: Vec<ColumnMetadata>,
    pub indexes: Vec<IndexMetadata>,
    pub relationships: Vec<RelationshipMetadata>,
    pub table_stats: Vec<TableStats>,
}

/// Detailed table information response
#[derive(Debug, Serialize)]
pub struct TableDetails {
    pub table: TableMetadata,
    pub columns: Vec<ColumnMetadata>,
    pub indexes: Vec<IndexMetadata>,
    pub outgoing_relationships: Vec<RelationshipMetadata>,
    pub incoming_relationships: Vec<RelationshipMetadata>,
    pub stats: Option<TableStats>,
}

/// Get complete schema metadata for a workspace
#[tauri::command]
pub async fn get_schema_metadata_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<SchemaSnapshot, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    use crate::database::provider::DatabaseProvider;
    use crate::database::providers::sqlite::SQLiteProvider;
    use std::sync::Arc;

    let mut provider = SQLiteProvider::new();
    provider
        .connect(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let provider_arc: Arc<dyn DatabaseProvider> = Arc::new(provider);
    let introspection_service = IntrospectionService::new(provider_arc);

    // Analyze schema - this returns an enriched SchemaSnapshot
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Convert enriched tables to basic TableMetadata
    let tables: Vec<TableMetadata> = schema_snapshot
        .tables
        .iter()
        .map(|t| t.metadata.clone())
        .collect();

    // Collect all columns
    let columns: Vec<ColumnMetadata> = schema_snapshot
        .tables
        .iter()
        .flat_map(|t| t.columns.iter().map(|c| c.metadata.clone()))
        .collect();

    // Collect all indexes
    let indexes: Vec<IndexMetadata> = schema_snapshot
        .tables
        .iter()
        .flat_map(|t| t.indexes.clone())
        .collect();

    // Collect all stats
    let table_stats: Vec<TableStats> = schema_snapshot
        .tables
        .iter()
        .filter_map(|t| t.stats.clone())
        .collect();

    Ok(SchemaSnapshot {
        tables,
        columns,
        indexes,
        relationships: schema_snapshot.relationships,
        table_stats,
    })
}

/// Get detailed information for a specific table
#[tauri::command]
pub async fn get_table_details_command(
    workspace_id: String,
    table_name: String,
    pool: State<'_, DbPool>,
) -> Result<TableDetails, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    use crate::database::provider::DatabaseProvider;
    use crate::database::providers::sqlite::SQLiteProvider;
    use std::sync::Arc;

    let mut provider = SQLiteProvider::new();
    provider
        .connect(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let provider_arc: Arc<dyn DatabaseProvider> = Arc::new(provider);
    let introspection_service = IntrospectionService::new(provider_arc);

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Find the requested table
    let enriched_table = schema_snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == table_name)
        .ok_or_else(|| format!("Table '{}' not found", table_name))?;

    // Extract columns
    let columns: Vec<ColumnMetadata> = enriched_table
        .columns
        .iter()
        .map(|c| c.metadata.clone())
        .collect();

    // Separate outgoing and incoming relationships
    let outgoing: Vec<RelationshipMetadata> = schema_snapshot
        .relationships
        .iter()
        .filter(|r| r.from_table == table_name)
        .cloned()
        .collect();

    let incoming: Vec<RelationshipMetadata> = schema_snapshot
        .relationships
        .iter()
        .filter(|r| r.to_table == table_name && r.from_table != table_name)
        .cloned()
        .collect();

    Ok(TableDetails {
        table: enriched_table.metadata.clone(),
        columns,
        indexes: enriched_table.indexes.clone(),
        outgoing_relationships: outgoing,
        incoming_relationships: incoming,
        stats: enriched_table.stats.clone(),
    })
}

/// Get all relationships in the schema
#[tauri::command]
pub async fn get_relationships_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<Vec<RelationshipMetadata>, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    use crate::database::provider::DatabaseProvider;
    use crate::database::providers::sqlite::SQLiteProvider;
    use std::sync::Arc;

    let mut provider = SQLiteProvider::new();
    provider
        .connect(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let provider_arc: Arc<dyn DatabaseProvider> = Arc::new(provider);
    let introspection_service = IntrospectionService::new(provider_arc);

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    Ok(schema_snapshot.relationships)
}
