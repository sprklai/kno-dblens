use serde::Serialize;
use std::sync::Arc;
use tauri::State;

use crate::database::connection_manager::ConnectionManager;
use crate::database::DbPool;
use crate::database::metadata::{
    CollectionMetadata, ColumnMetadata, ContainerMetadata, DatabaseParadigm,
    DocumentRelationshipMetadata, FieldMetadata, IndexMetadata, RelationshipMetadata,
    TableMetadata, TableStats,
};
use crate::database::provider::TableData;
use crate::services::introspection::IntrospectionService;
use crate::services::workspace::WorkspaceManager;

/// Complete schema snapshot response
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaSnapshot {
    // Relational database fields
    pub tables: Vec<TableMetadata>,
    pub columns: Vec<ColumnMetadata>,
    pub indexes: Vec<IndexMetadata>,
    pub relationships: Vec<RelationshipMetadata>,
    pub table_stats: Vec<TableStats>,

    // Document database fields (optional)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub collections: Option<Vec<CollectionMetadata>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fields: Option<Vec<FieldMetadata>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub document_relationships: Option<Vec<DocumentRelationshipMetadata>>,

    /// Database paradigm (relational, document, etc.)
    pub paradigm: DatabaseParadigm,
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
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<SchemaSnapshot, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Get or create provider using connection manager
    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Get the database paradigm
    let paradigm = provider.provider_paradigm();

    // For document databases, fetch document-specific metadata
    let (collections, fields, document_relationships) =
        if paradigm == DatabaseParadigm::Document {
            // Get containers (collections for MongoDB)
            let containers = provider
                .get_containers()
                .await
                .map_err(|e| format!("Failed to get containers: {}", e))?;

            // Extract collections from containers
            let collections: Vec<CollectionMetadata> = containers
                .into_iter()
                .filter_map(|c| match c {
                    ContainerMetadata::Collection(col) => Some(col),
                    ContainerMetadata::Table(_) => None,
                })
                .collect();

            // Get document relationships
            let doc_relationships = provider
                .get_document_relationships()
                .await
                .map_err(|e| format!("Failed to get document relationships: {}", e))?;

            // Get fields for all collections
            let mut all_fields: Vec<FieldMetadata> = Vec::new();
            for collection in &collections {
                if let Ok(structure) = provider.get_container_structure(&collection.name).await {
                    if let crate::database::metadata::ContainerStructure::Document {
                        fields, ..
                    } = structure
                    {
                        all_fields.extend(fields);
                    }
                }
            }

            (Some(collections), Some(all_fields), Some(doc_relationships))
        } else {
            (None, None, None)
        };

    // Create introspection service for schema analysis
    let introspection_service = IntrospectionService::new(provider);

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
        collections,
        fields,
        document_relationships,
        paradigm,
    })
}

/// Get detailed information for a specific table
#[tauri::command]
pub async fn get_table_details_command(
    workspace_id: String,
    table_name: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<TableDetails, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Get or create provider using connection manager
    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider);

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
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<Vec<RelationshipMetadata>, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Get or create provider using connection manager
    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider);

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    Ok(schema_snapshot.relationships)
}

/// Search result item
#[derive(Debug, Serialize)]
pub struct SearchResult {
    pub entity_type: String, // "table", "column", "index", "relationship"
    pub entity_id: String,
    pub name: String,
    pub description: String,
    pub relevance_score: f32,
}

/// Search schema for tables, columns, indexes, and relationships
#[tauri::command]
pub async fn search_schema_command(
    workspace_id: String,
    query: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<Vec<SearchResult>, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Get or create provider using connection manager
    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider);

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    let query_lower = query.to_lowercase();
    let mut results = Vec::new();

    // Search tables
    for table in &schema_snapshot.tables {
        let name_lower = table.metadata.name.to_lowercase();
        if name_lower.contains(&query_lower) {
            let relevance = calculate_relevance(&query_lower, &name_lower);
            results.push(SearchResult {
                entity_type: "table".to_string(),
                entity_id: table.metadata.name.clone(),
                name: table.metadata.name.clone(),
                description: format!("Table with {} columns", table.columns.len()),
                relevance_score: relevance,
            });
        }
    }

    // Search columns
    for table in &schema_snapshot.tables {
        for column in &table.columns {
            let name_lower = column.metadata.name.to_lowercase();
            let full_name = format!("{}.{}", table.metadata.name, column.metadata.name);
            if name_lower.contains(&query_lower) {
                let relevance = calculate_relevance(&query_lower, &name_lower);
                results.push(SearchResult {
                    entity_type: "column".to_string(),
                    entity_id: full_name.clone(),
                    name: full_name,
                    description: format!(
                        "{} column in {}",
                        column.metadata.data_type, table.metadata.name
                    ),
                    relevance_score: relevance,
                });
            }
        }
    }

    // Search indexes
    for table in &schema_snapshot.tables {
        for index in &table.indexes {
            let name_lower = index.name.to_lowercase();
            if name_lower.contains(&query_lower) {
                let relevance = calculate_relevance(&query_lower, &name_lower);
                results.push(SearchResult {
                    entity_type: "index".to_string(),
                    entity_id: format!("{}.{}", table.metadata.name, index.name),
                    name: index.name.clone(),
                    description: format!(
                        "{} index on {} ({})",
                        if index.is_unique {
                            "Unique"
                        } else {
                            "Non-unique"
                        },
                        table.metadata.name,
                        index.columns.join(", ")
                    ),
                    relevance_score: relevance,
                });
            }
        }
    }

    // Search relationships
    for relationship in &schema_snapshot.relationships {
        let from_table_lower = relationship.from_table.to_lowercase();
        let to_table_lower = relationship.to_table.to_lowercase();
        let from_col_lower = relationship.from_column.to_lowercase();
        let to_col_lower = relationship.to_column.to_lowercase();

        if from_table_lower.contains(&query_lower)
            || to_table_lower.contains(&query_lower)
            || from_col_lower.contains(&query_lower)
            || to_col_lower.contains(&query_lower)
        {
            let search_text = format!(
                "{} {} {} {}",
                from_table_lower, to_table_lower, from_col_lower, to_col_lower
            );
            let relevance = calculate_relevance(&query_lower, &search_text);
            results.push(SearchResult {
                entity_type: "relationship".to_string(),
                entity_id: format!(
                    "{}.{}->{}",
                    relationship.from_table, relationship.from_column, relationship.to_table
                ),
                name: format!(
                    "{}.{} → {}.{}",
                    relationship.from_table,
                    relationship.from_column,
                    relationship.to_table,
                    relationship.to_column
                ),
                description: format!(
                    "{} relationship",
                    if relationship.is_explicit {
                        "Foreign key"
                    } else {
                        "Inferred"
                    }
                ),
                relevance_score: relevance,
            });
        }
    }

    // Sort by relevance score (descending)
    results.sort_by(|a, b| b.relevance_score.partial_cmp(&a.relevance_score).unwrap());

    Ok(results)
}

/// Calculate relevance score for search results
fn calculate_relevance(query: &str, text: &str) -> f32 {
    // Exact match gets highest score
    if text == query {
        return 1.0;
    }

    // Starts with query gets high score
    if text.starts_with(query) {
        return 0.9;
    }

    // Contains query gets medium score
    if text.contains(query) {
        // Score based on position (earlier is better)
        let position = text.find(query).unwrap_or(text.len());
        let position_score = 1.0 - (position as f32 / text.len() as f32);
        return 0.5 + (position_score * 0.3);
    }

    // Fuzzy match (contains all characters in order)
    let mut query_chars = query.chars();
    let mut current_char = query_chars.next();
    let mut matches = 0;

    for text_char in text.chars() {
        if let Some(qc) = current_char {
            if text_char == qc {
                matches += 1;
                current_char = query_chars.next();
            }
        }
    }

    if matches == query.len() {
        return 0.3;
    }

    0.0
}

/// Query table data with pagination
#[tauri::command]
pub async fn query_table_command(
    workspace_id: String,
    table_name: String,
    limit: usize,
    offset: usize,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<TableData, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Get or create provider using connection manager
    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Query table data
    provider
        .query_table(&table_name, limit, offset)
        .await
        .map_err(|e| format!("Failed to query table data: {}", e))
}
