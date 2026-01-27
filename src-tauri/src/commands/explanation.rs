use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::State;

use crate::ai::agents::query_agent::QueryExplanationAgent;
use crate::ai::verbosity::Verbosity;
use crate::ai::agents::relationship_agent::RelationshipInferenceAgent;
use crate::ai::agents::schema_agent::SchemaInterpretationAgent;
use crate::ai::providers::create_provider_from_db;
use crate::database::DbPool;
use crate::database::providers::ProviderFactory;
use crate::services::introspection::IntrospectionService;
use crate::services::knowledge_store::KnowledgeStore;
use crate::services::schema_fingerprint::FingerprintService;
use crate::services::workspace::WorkspaceManager;

/// Evidence citation linking explanation to schema elements
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Evidence {
    pub entity_type: String, // "table", "column", "relationship", "constraint"
    pub entity_id: String,   // e.g., "users.id", "users->posts"
    pub description: String,
}

/// Table explanation response
#[derive(Debug, Serialize, Deserialize)]
pub struct TableExplanation {
    pub table_name: String,
    pub explanation: String,
    pub evidence: Vec<Evidence>,
    pub confidence: f32,
    pub cached: bool,
}

/// Column explanation response
#[derive(Debug, Serialize, Deserialize)]
pub struct ColumnExplanation {
    pub table_name: String,
    pub column_name: String,
    pub explanation: String,
    pub evidence: Vec<Evidence>,
    pub confidence: f32,
    pub cached: bool,
}

/// Relationship explanation response
#[derive(Debug, Serialize, Deserialize)]
pub struct RelationshipExplanation {
    pub from_table: String,
    pub to_table: String,
    pub from_column: String,
    pub to_column: String,
    pub explanation: String,
    pub evidence: Vec<Evidence>,
    pub confidence: f32,
    pub cached: bool,
}

/// Explain a table's purpose and role
/// API key is now provided as a parameter (stored in OS keychain on frontend)
#[tauri::command]
pub async fn explain_table_command(
    workspace_id: String,
    table_name: String,
    provider_id: String,
    _model_id: String,
    api_key: String,
    verbosity: Option<String>,
    pool: State<'_, DbPool>,
) -> Result<TableExplanation, String> {
    // Resolve verbosity - use setting if not provided
    let verbosity_str = match verbosity {
        Some(v) => v,
        None => {
            // Read from settings database
            let mut conn = pool.get().map_err(|e| format!("Failed to get database connection: {}", e))?;
            let settings = crate::services::settings::get_settings(&mut conn)
                .map_err(|e| format!("Failed to read settings: {}", e))?;
            settings.explanation_verbosity
        }
    };

    let verbosity: Verbosity = verbosity_str
        .parse()
        .unwrap_or_else(|_| Verbosity::Balanced);

    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let provider = ProviderFactory::create(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint = FingerprintService::compute_fingerprint(&schema_snapshot);

    // Find the requested table
    let enriched_table = schema_snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == table_name)
        .ok_or_else(|| format!("Table '{}' not found", table_name))?;

    // Create LLM provider dynamically from database config
    let llm_provider = create_provider_from_db(&pool, &provider_id, &api_key).await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create schema agent with knowledge store and verbosity
    let schema_agent = SchemaInterpretationAgent::with_knowledge_store(llm_provider, knowledge_store)
        .with_verbosity(verbosity);

    // Explain table
    let result = schema_agent
        .explain_table(
            enriched_table.clone(),
            &workspace_id,
            &fingerprint.overall_hash,
        )
        .await
        .map_err(|e| format!("Failed to explain table: {}", e))?;

    // Convert evidence strings to Evidence objects
    let evidence = result.evidence.iter().map(|e| parse_evidence(e)).collect();

    Ok(TableExplanation {
        table_name: table_name.clone(),
        explanation: result.explanation,
        evidence,
        confidence: result.confidence,
        cached: result.from_cache,
    })
}

/// Get a cached table explanation without generating a new one
#[tauri::command]
pub async fn get_table_explanation_command(
    workspace_id: String,
    table_name: String,
    pool: State<'_, DbPool>,
) -> Result<Option<TableExplanation>, String> {
    use crate::services::knowledge_store::EntityType;

    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let provider = ProviderFactory::create(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider.clone());

    // Analyze schema to get fingerprint
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint = FingerprintService::compute_fingerprint(&schema_snapshot);

    // Create knowledge store
    let knowledge_store = KnowledgeStore::new(pool.inner().clone());

    // Entity ID for table explanations is "table:{table_name}"
    let entity_id = format!("table:{}", table_name);

    // Try to get cached explanation
    match knowledge_store.get_explanation(&workspace_id, &entity_id, &fingerprint.overall_hash) {
        Ok(Some(data)) => {
            // Only return if it's a table explanation
            if data.entity_type == EntityType::Table {
                let evidence = data
                    .evidence
                    .unwrap_or_default()
                    .iter()
                    .map(|e| parse_evidence(e))
                    .collect();

                Ok(Some(TableExplanation {
                    table_name,
                    explanation: data.explanation,
                    evidence,
                    confidence: data.confidence.unwrap_or(0.8),
                    cached: true,
                }))
            } else {
                Ok(None)
            }
        }
        Ok(None) => Ok(None),
        Err(e) => Err(format!("Failed to get explanation: {}", e)),
    }
}

/// Get cached table explanation WITHOUT database connection (offline mode)
/// This returns the most recent cached explanation regardless of fingerprint
#[tauri::command]
pub async fn get_cached_table_explanation_offline_command(
    workspace_id: String,
    table_name: String,
    pool: State<'_, DbPool>,
) -> Result<Option<TableExplanation>, String> {
    use crate::services::knowledge_store::EntityType;

    // Create knowledge store
    let knowledge_store = KnowledgeStore::new(pool.inner().clone());

    // Entity ID for table explanations is "table:{table_name}"
    let entity_id = format!("table:{}", table_name);

    // Get the most recent cached explanation (ignore fingerprint for offline mode)
    match knowledge_store.get_latest_explanation(&workspace_id, &entity_id) {
        Ok(Some(data)) => {
            // Only return if it's a table explanation
            if data.entity_type == EntityType::Table {
                let evidence = data
                    .evidence
                    .unwrap_or_default()
                    .iter()
                    .map(|e| parse_evidence(e))
                    .collect();

                Ok(Some(TableExplanation {
                    table_name,
                    explanation: data.explanation,
                    evidence,
                    confidence: data.confidence.unwrap_or(0.8),
                    cached: true,
                }))
            } else {
                Ok(None)
            }
        }
        Ok(None) => Ok(None),
        Err(e) => Err(format!("Failed to get cached explanation: {}", e)),
    }
}

/// Explain a column's meaning and purpose
/// API key is now provided as a parameter (stored in OS keychain on frontend)
#[tauri::command]
pub async fn explain_column_command(
    workspace_id: String,
    table_name: String,
    column_name: String,
    provider_id: String,
    _model_id: String,
    api_key: String,
    verbosity: Option<String>,
    pool: State<'_, DbPool>,
) -> Result<ColumnExplanation, String> {
    // Resolve verbosity - use setting if not provided
    let verbosity_str = match verbosity {
        Some(v) => v,
        None => {
            // Read from settings database
            let mut conn = pool.get().map_err(|e| format!("Failed to get database connection: {}", e))?;
            let settings = crate::services::settings::get_settings(&mut conn)
                .map_err(|e| format!("Failed to read settings: {}", e))?;
            settings.explanation_verbosity
        }
    };

    let verbosity: Verbosity = verbosity_str
        .parse()
        .unwrap_or_else(|_| Verbosity::Balanced);

    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let provider = ProviderFactory::create(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint = FingerprintService::compute_fingerprint(&schema_snapshot);

    // Find the requested table
    let enriched_table = schema_snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == table_name)
        .ok_or_else(|| format!("Table '{}' not found", table_name))?;

    // Find the requested column
    let enriched_column = enriched_table
        .columns
        .iter()
        .find(|c| c.metadata.name == column_name)
        .ok_or_else(|| format!("Column '{}.{}' not found", table_name, column_name))?;

    // Create LLM provider dynamically from database config
    let llm_provider = create_provider_from_db(&pool, &provider_id, &api_key).await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create schema agent with knowledge store and verbosity
    let schema_agent =
        SchemaInterpretationAgent::with_knowledge_store(llm_provider, knowledge_store)
            .with_verbosity(verbosity);

    // Explain column
    let result = schema_agent
        .explain_column(
            table_name.clone(),
            enriched_column.clone(),
            enriched_table.columns.clone(),
            &workspace_id,
            &fingerprint.overall_hash,
        )
        .await
        .map_err(|e| format!("Failed to explain column: {}", e))?;

    // Convert evidence strings to Evidence objects
    let evidence = result.evidence.iter().map(|e| parse_evidence(e)).collect();

    Ok(ColumnExplanation {
        table_name: table_name.clone(),
        column_name: column_name.clone(),
        explanation: result.explanation,
        evidence,
        confidence: result.confidence,
        cached: result.from_cache,
    })
}

/// Explain a relationship between tables
/// API key is now provided as a parameter (stored in OS keychain on frontend)
#[tauri::command]
pub async fn explain_relationship_command(
    workspace_id: String,
    from_table: String,
    to_table: String,
    from_column: String,
    to_column: String,
    provider_id: String,
    _model_id: String,
    api_key: String,
    verbosity: Option<String>,
    pool: State<'_, DbPool>,
) -> Result<RelationshipExplanation, String> {
    // Resolve verbosity - use setting if not provided
    let verbosity_str = match verbosity {
        Some(v) => v,
        None => {
            // Read from settings database
            let mut conn = pool.get().map_err(|e| format!("Failed to get database connection: {}", e))?;
            let settings = crate::services::settings::get_settings(&mut conn)
                .map_err(|e| format!("Failed to read settings: {}", e))?;
            settings.explanation_verbosity
        }
    };

    let verbosity: Verbosity = verbosity_str
        .parse()
        .unwrap_or_else(|_| Verbosity::Balanced);
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let provider = ProviderFactory::create(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint = FingerprintService::compute_fingerprint(&schema_snapshot);

    // Find the relationship
    let relationship = schema_snapshot
        .relationships
        .iter()
        .find(|r| {
            r.from_table == from_table
                && r.to_table == to_table
                && r.from_column == from_column
                && r.to_column == to_column
        })
        .ok_or_else(|| {
            format!(
                "Relationship from {}.{} to {}.{} not found",
                from_table, from_column, to_table, to_column
            )
        })?
        .clone();

    // Find the tables for context
    let from_table_info = schema_snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == from_table)
        .cloned();

    let to_table_info = schema_snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == to_table)
        .cloned();

    // Create LLM provider dynamically from database config
    let llm_provider = create_provider_from_db(&pool, &provider_id, &api_key).await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create relationship agent with knowledge store and verbosity
    let relationship_agent =
        RelationshipInferenceAgent::with_knowledge_store(llm_provider, knowledge_store)
            .with_verbosity(verbosity);

    // Explain relationship
    let result = relationship_agent
        .explain_relationship(
            from_table.clone(),
            to_table.clone(),
            relationship,
            from_table_info,
            to_table_info,
            &workspace_id,
            &fingerprint.overall_hash,
        )
        .await
        .map_err(|e| format!("Failed to explain relationship: {}", e))?;

    // Convert evidence strings to Evidence objects
    let evidence = result.evidence.iter().map(|e| parse_evidence(e)).collect();

    Ok(RelationshipExplanation {
        from_table: from_table.clone(),
        to_table: to_table.clone(),
        from_column: from_column.clone(),
        to_column: to_column.clone(),
        explanation: result.explanation,
        evidence,
        confidence: result.confidence,
        cached: result.from_cache,
    })
}

/// Query explanation response
#[derive(Debug, Serialize, Deserialize)]
pub struct QueryExplanationResponse {
    pub sql: String,
    pub structure: serde_json::Value,
    pub explanation: String,
    pub confidence: f32,
    pub cached: bool,
}

/// Query comparison response
#[derive(Debug, Serialize, Deserialize)]
pub struct QueryComparisonResponse {
    pub query1: String,
    pub query2: String,
    pub structural_diff: String,
    pub semantic_diff: String,
    pub differences: Vec<String>,
    pub confidence: f32,
}

/// Explain a SQL query
/// API key is now provided as a parameter (stored in OS keychain on frontend)
#[tauri::command]
pub async fn explain_query_command(
    workspace_id: String,
    sql: String,
    provider_id: String,
    _model_id: String,
    api_key: String,
    verbosity: Option<String>,
    pool: State<'_, DbPool>,
) -> Result<QueryExplanationResponse, String> {
    // Resolve verbosity - use setting if not provided
    let verbosity_str = match verbosity {
        Some(v) => v,
        None => {
            // Read from settings database
            let mut conn = pool.get().map_err(|e| format!("Failed to get database connection: {}", e))?;
            let settings = crate::services::settings::get_settings(&mut conn)
                .map_err(|e| format!("Failed to read settings: {}", e))?;
            settings.explanation_verbosity
        }
    };

    let verbosity: Verbosity = verbosity_str
        .parse()
        .unwrap_or_else(|_| Verbosity::Balanced);

    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let provider = ProviderFactory::create(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint = FingerprintService::compute_fingerprint(&schema_snapshot);

    // Create LLM provider dynamically from database config
    let llm_provider = create_provider_from_db(&pool, &provider_id, &api_key).await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create query agent with knowledge store and verbosity
    let query_agent = QueryExplanationAgent::with_knowledge_store(llm_provider, knowledge_store)
        .with_verbosity(verbosity);

    // Explain query (with optional context about schema)
    let context = Some(format!(
        "Database has {} tables",
        schema_snapshot.tables.len()
    ));

    let result = query_agent
        .explain_query(&sql, context, &workspace_id, &fingerprint.overall_hash)
        .await
        .map_err(|e| format!("Failed to explain query: {}", e))?;

    // Serialize structure to JSON
    let structure = serde_json::to_value(&result.structure)
        .map_err(|e| format!("Failed to serialize query structure: {}", e))?;

    Ok(QueryExplanationResponse {
        sql: result.sql,
        structure,
        explanation: result.explanation,
        confidence: result.confidence,
        cached: result.from_cache,
    })
}

/// Compare two SQL queries
/// API key is now provided as a parameter (stored in OS keychain on frontend)
#[tauri::command]
pub async fn compare_queries_command(
    workspace_id: String,
    sql1: String,
    sql2: String,
    provider_id: String,
    _model_id: String,
    api_key: String,
    pool: State<'_, DbPool>,
) -> Result<QueryComparisonResponse, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let provider = ProviderFactory::create(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let _fingerprint = FingerprintService::compute_fingerprint(&schema_snapshot);

    // Create LLM provider dynamically from database config
    let llm_provider = create_provider_from_db(&pool, &provider_id, &api_key).await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create query agent with knowledge store
    let query_agent = QueryExplanationAgent::with_knowledge_store(llm_provider, knowledge_store);

    // Compare queries
    let result = query_agent
        .compare_queries(
            &sql1,
            &sql2,
            Some("Query 1".to_string()),
            Some("Query 2".to_string()),
        )
        .await
        .map_err(|e| format!("Failed to compare queries: {}", e))?;

    // Serialize structural diff
    let structural_diff_json = serde_json::to_string(&result.structural_diff)
        .map_err(|e| format!("Failed to serialize structural diff: {}", e))?;

    // Extract key differences from structural diff
    let mut differences = Vec::new();
    if !result.structural_diff.tables_added.is_empty() {
        differences.push(format!(
            "Tables added: {}",
            result.structural_diff.tables_added.join(", ")
        ));
    }
    if !result.structural_diff.tables_removed.is_empty() {
        differences.push(format!(
            "Tables removed: {}",
            result.structural_diff.tables_removed.join(", ")
        ));
    }
    if result.structural_diff.joins_changed {
        differences.push("Joins changed".to_string());
    }
    if result.structural_diff.where_changed {
        differences.push("WHERE clause changed".to_string());
    }
    if result.structural_diff.group_by_changed {
        differences.push("GROUP BY changed".to_string());
    }
    if result.structural_diff.order_by_changed {
        differences.push("ORDER BY changed".to_string());
    }

    Ok(QueryComparisonResponse {
        query1: sql1,
        query2: sql2,
        structural_diff: structural_diff_json,
        semantic_diff: result.explanation,
        differences,
        confidence: result.confidence,
    })
}

/// Parse evidence string into Evidence object
/// Format: "type:id" (e.g., "table:users", "column:users.id")
fn parse_evidence(evidence_str: &str) -> Evidence {
    let parts: Vec<&str> = evidence_str.splitn(2, ':').collect();
    if parts.len() == 2 {
        Evidence {
            entity_type: parts[0].to_string(),
            entity_id: parts[1].to_string(),
            description: "Referenced in explanation".to_string(),
        }
    } else {
        Evidence {
            entity_type: "unknown".to_string(),
            entity_id: evidence_str.to_string(),
            description: "Referenced in explanation".to_string(),
        }
    }
}
