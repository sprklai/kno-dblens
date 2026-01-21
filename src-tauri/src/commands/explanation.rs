use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::State;

use crate::ai::agents::relationship_agent::RelationshipInferenceAgent;
use crate::ai::agents::schema_agent::SchemaInterpretationAgent;
use crate::ai::providers::vercel_gateway::{VercelAIGatewayConfig, VercelAIGatewayProvider};
use crate::database::provider::DatabaseProvider;
use crate::database::providers::sqlite::SQLiteProvider;
use crate::database::DbPool;
use crate::services::credential_store::{CredentialStore, CredentialType};
use crate::services::introspection::IntrospectionService;
use crate::services::knowledge_store::KnowledgeStore;
use crate::services::schema_fingerprint::SchemaFingerprint;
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
    pub evidence: Vec\u003cEvidence\u003e,
    pub confidence: f32,
    pub cached: bool,
}

/// Column explanation response
#[derive(Debug, Serialize, Deserialize)]
pub struct ColumnExplanation {
    pub table_name: String,
    pub column_name: String,
    pub explanation: String,
    pub evidence: Vec\u003cEvidence\u003e,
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
    pub evidence: Vec\u003cEvidence\u003e,
    pub confidence: f32,
    pub cached: bool,
}

/// Explain a table's purpose and role
#[tauri::command]
pub async fn explain_table_command(
    workspace_id: String,
    table_name: String,
    pool: State\u003c'_, DbPool\u003e,
) -\u003e Result\u003cTableExplanation, String\u003e {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(\u0026workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let mut provider = SQLiteProvider::new();
    provider
        .connect(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let provider_arc: Arc\u003cdyn DatabaseProvider\u003e = Arc::new(provider);
    let introspection_service = IntrospectionService::new(provider_arc.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint_service = SchemaFingerprint::new();
    let fingerprint = fingerprint_service.compute(\u0026schema_snapshot);

    // Find the requested table
    let enriched_table = schema_snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == table_name)
        .ok_or_else(|| format!("Table '{}' not found", table_name))?;

    // Get API key from credential store
    let credential_store = CredentialStore::new();
    let api_key = credential_store
        .get_credentials(CredentialType::VercelAIGateway, "default")
        .map_err(|e| format!("Failed to get API key: {}. Please configure your Vercel AI Gateway API key in settings.", e))?;

    // Create LLM provider
    let llm_config = VercelAIGatewayConfig::new(api_key)
        .with_default_model("anthropic/claude-sonnet-4.5");
    
    let llm_provider = Arc::new(
        VercelAIGatewayProvider::new(llm_config)
            .map_err(|e| format!("Failed to create LLM provider: {}", e))?
    );

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create schema agent with knowledge store
    let schema_agent = SchemaInterpretationAgent::with_knowledge_store(
        llm_provider,
        knowledge_store,
    );

    // Explain table
    let result = schema_agent
        .explain_table(
            enriched_table.clone(),
            \u0026workspace_id,
            \u0026fingerprint.full_hash,
        )
        .await
        .map_err(|e| format!("Failed to explain table: {}", e))?;

    // Convert evidence strings to Evidence objects
    let evidence = result
        .evidence
        .iter()
        .map(|e| parse_evidence(e))
        .collect();

    Ok(TableExplanation {
        table_name: table_name.clone(),
        explanation: result.explanation,
        evidence,
        confidence: result.confidence,
        cached: result.from_cache,
    })
}

/// Explain a column's meaning and purpose
#[tauri::command]
pub async fn explain_column_command(
    workspace_id: String,
    table_name: String,
    column_name: String,
    pool: State\u003c'_, DbPool\u003e,
) -\u003e Result\u003cColumnExplanation, String\u003e {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(\u0026workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let mut provider = SQLiteProvider::new();
    provider
        .connect(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let provider_arc: Arc\u003cdyn DatabaseProvider\u003e = Arc::new(provider);
    let introspection_service = IntrospectionService::new(provider_arc.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint_service = SchemaFingerprint::new();
    let fingerprint = fingerprint_service.compute(\u0026schema_snapshot);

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

    // Get API key from credential store
    let credential_store = CredentialStore::new();
    let api_key = credential_store
        .get_credentials(CredentialType::VercelAIGateway, "default")
        .map_err(|e| format!("Failed to get API key: {}. Please configure your Vercel AI Gateway API key in settings.", e))?;

    // Create LLM provider
    let llm_config = VercelAIGatewayConfig::new(api_key)
        .with_default_model("anthropic/claude-sonnet-4.5");
    
    let llm_provider = Arc::new(
        VercelAIGatewayProvider::new(llm_config)
            .map_err(|e| format!("Failed to create LLM provider: {}", e))?
    );

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create schema agent with knowledge store
    let schema_agent = SchemaInterpretationAgent::with_knowledge_store(
        llm_provider,
        knowledge_store,
    );

    // Explain column
    let result = schema_agent
        .explain_column(
            table_name.clone(),
            enriched_column.clone(),
            enriched_table.columns.clone(),
            \u0026workspace_id,
            \u0026fingerprint.full_hash,
        )
        .await
        .map_err(|e| format!("Failed to explain column: {}", e))?;

    // Convert evidence strings to Evidence objects
    let evidence = result
        .evidence
        .iter()
        .map(|e| parse_evidence(e))
        .collect();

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
#[tauri::command]
pub async fn explain_relationship_command(
    workspace_id: String,
    from_table: String,
    to_table: String,
    from_column: String,
    to_column: String,
    pool: State\u003c'_, DbPool\u003e,
) -\u003e Result\u003cRelationshipExplanation, String\u003e {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(\u0026workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let mut provider = SQLiteProvider::new();
    provider
        .connect(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let provider_arc: Arc\u003cdyn DatabaseProvider\u003e = Arc::new(provider);
    let introspection_service = IntrospectionService::new(provider_arc.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint_service = SchemaFingerprint::new();
    let fingerprint = fingerprint_service.compute(\u0026schema_snapshot);

    // Find the relationship
    let relationship = schema_snapshot
        .relationships
        .iter()
        .find(|r| {
            r.from_table == from_table
                \u0026\u0026 r.to_table == to_table
                \u0026\u0026 r.from_column == from_column
                \u0026\u0026 r.to_column == to_column
        })
        .ok_or_else(|| {
            format!(
                "Relationship from {}.{} to {}.{} not found",
                from_table, from_column, to_table, to_column
            )
        })?;

    // Get API key from credential store
    let credential_store = CredentialStore::new();
    let api_key = credential_store
        .get_credentials(CredentialType::VercelAIGateway, "default")
        .map_err(|e| format!("Failed to get API key: {}. Please configure your Vercel AI Gateway API key in settings.", e))?;

    // Create LLM provider
    let llm_config = VercelAIGatewayConfig::new(api_key)
        .with_default_model("anthropic/claude-sonnet-4.5");
    
    let llm_provider = Arc::new(
        VercelAIGatewayProvider::new(llm_config)
            .map_err(|e| format!("Failed to create LLM provider: {}", e))?
    );

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create relationship agent with knowledge store
    let relationship_agent = RelationshipInferenceAgent::with_knowledge_store(
        llm_provider,
        knowledge_store,
    );

    // Explain relationship
    let result = relationship_agent
        .explain_relationship(
            relationship,
            \u0026schema_snapshot,
            \u0026workspace_id,
            \u0026fingerprint.full_hash,
        )
        .await
        .map_err(|e| format!("Failed to explain relationship: {}", e))?;

    // Convert evidence strings to Evidence objects
    let evidence = result
        .evidence
        .iter()
        .map(|e| parse_evidence(e))
        .collect();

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

/// Parse evidence string into Evidence object
/// Format: "type:id" (e.g., "table:users", "column:users.id")
fn parse_evidence(evidence_str: \u0026str) -\u003e Evidence {
    let parts: Vec\u003c\u0026str\u003e = evidence_str.splitn(2, ':').collect();
    if parts.len() == 2 {
        Evidence {
            entity_type: parts[0].to_string(),
            entity_id: parts[1].to_string(),
            description: format!("Referenced in explanation"),
        }
    } else {
        Evidence {
            entity_type: "unknown".to_string(),
            entity_id: evidence_str.to_string(),
            description: format!("Referenced in explanation"),
        }
    }
}
