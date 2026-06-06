use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::State;

use crate::ai::agents::onboarding_agent::OnboardingAgent;
use crate::ai::providers::vercel_gateway::{VercelAIGatewayConfig, VercelAIGatewayProvider};
use crate::database::DbPool;
use crate::database::metadata::DatabaseType;
use crate::database::providers::ProviderFactory;
use crate::services::introspection::IntrospectionService;
use crate::services::knowledge_store::KnowledgeStore;
use crate::services::schema_fingerprint::FingerprintService;
use crate::services::workspace::WorkspaceManager;

/// Onboarding summary response
#[derive(Debug, Serialize, Deserialize)]
pub struct OnboardingSummary {
    pub documentation: String,
    pub cached: bool,
}

/// Generate onboarding documentation for a workspace
/// API key is now provided as a parameter (stored in Stronghold on frontend)
#[tauri::command]
pub async fn generate_onboarding_summary_command(
    workspace_id: String,
    api_key: String,
    pool: State<'_, DbPool>,
) -> Result<OnboardingSummary, String> {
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

    // Create LLM provider
    let llm_config =
        VercelAIGatewayConfig::new(&api_key).with_default_model("google/gemini-3-flash");

    let llm_provider = Arc::new(
        VercelAIGatewayProvider::new(llm_config)
            .map_err(|e| format!("Failed to create LLM provider: {}", e))?,
    );

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create onboarding agent with knowledge store
    let onboarding_agent = OnboardingAgent::with_knowledge_store(llm_provider, knowledge_store);

    // Generate full onboarding documentation
    let result = onboarding_agent
        .generate_full_onboarding(
            workspace.name.clone(),
            DatabaseType::SQLite,
            schema_snapshot.tables,
            schema_snapshot.patterns_detected,
            &workspace_id,
            &fingerprint.overall_hash,
        )
        .await
        .map_err(|e| format!("Failed to generate onboarding: {}", e))?;

    Ok(OnboardingSummary {
        documentation: result.documentation,
        cached: result.from_cache,
    })
}

/// Database overview response
#[derive(Debug, Serialize, Deserialize)]
pub struct DatabaseOverview {
    pub overview: String,
    pub cached: bool,
    pub confidence: f32,
}

/// Generate high-level database overview (what the database represents)
/// API key is now provided as a parameter (stored in Stronghold on frontend)
#[tauri::command]
pub async fn generate_database_overview_command(
    workspace_id: String,
    api_key: String,
    pool: State<'_, DbPool>,
) -> Result<DatabaseOverview, String> {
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

    // Create LLM provider
    let llm_config =
        VercelAIGatewayConfig::new(&api_key).with_default_model("google/gemini-3-flash");

    let llm_provider = Arc::new(
        VercelAIGatewayProvider::new(llm_config)
            .map_err(|e| format!("Failed to create LLM provider: {}", e))?,
    );

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create onboarding agent
    let onboarding_agent = OnboardingAgent::with_knowledge_store(llm_provider, knowledge_store);

    // Generate database overview (high-level insights only, no stats)
    let result = onboarding_agent
        .generate_database_overview(
            workspace.name.clone(),
            schema_snapshot.tables,
            schema_snapshot.patterns_detected,
            &workspace_id,
            &fingerprint.overall_hash,
        )
        .await
        .map_err(|e| format!("Failed to generate database overview: {}", e))?;

    // Save the overview to the workspace
    workspace_manager
        .save_database_summary(&workspace_id, &result.documentation)
        .map_err(|e| format!("Failed to save database summary: {}", e))?;

    Ok(DatabaseOverview {
        overview: result.documentation,
        cached: result.from_cache,
        confidence: result.confidence,
    })
}

/// Table explanation progress response
#[derive(Debug, Serialize, Deserialize)]
pub struct TableExplanationProgress {
    pub current: usize,
    pub total: usize,
    pub table_name: String,
    pub completed: bool,
}

/// Generate explanations for all tables in a workspace (async background task)
/// API key is now provided as a parameter (stored in Stronghold on frontend)
#[tauri::command]
pub async fn generate_all_table_explanations_command(
    workspace_id: String,
    api_key: String,
    pool: State<'_, DbPool>,
) -> Result<TableExplanationProgress, String> {
    use crate::ai::agents::schema_agent::SchemaInterpretationAgent;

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

    // Create LLM provider
    let llm_config =
        VercelAIGatewayConfig::new(&api_key).with_default_model("anthropic/claude-sonnet-4.5");

    let llm_provider = Arc::new(
        VercelAIGatewayProvider::new(llm_config)
            .map_err(|e| format!("Failed to create LLM provider: {}", e))?,
    );

    // Create knowledge store for caching
    let knowledge_store = Arc::new(KnowledgeStore::new(pool.inner().clone()));

    // Create schema agent
    let schema_agent =
        SchemaInterpretationAgent::with_knowledge_store(llm_provider, knowledge_store);

    let total_tables = schema_snapshot.tables.len();

    // Generate explanations for all tables
    for (_index, table) in schema_snapshot.tables.iter().enumerate() {
        let _ = schema_agent
            .explain_table(
                table.clone(),
                &workspace_id,
                &fingerprint.overall_hash,
            )
            .await;
        
        // Note: In a real implementation, we'd emit progress events here
        // For now, we just continue processing
    }

    Ok(TableExplanationProgress {
        current: total_tables,
        total: total_tables,
        table_name: "All tables".to_string(),
        completed: true,
    })
}

/// Cached database overview response (includes confidence when available)
#[derive(Debug, Serialize, Deserialize)]
pub struct CachedDatabaseOverview {
    pub overview: String,
    pub confidence: Option<f32>,
}

/// Get the stored database overview for a workspace
/// Returns the overview text and confidence (if available from KnowledgeStore)
#[tauri::command]
pub fn get_database_overview_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<Option<CachedDatabaseOverview>, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get the overview text from workspace
    let overview = workspace_manager
        .get_database_summary(&workspace_id)
        .map_err(|e| format!("Failed to get database summary: {}", e))?;

    match overview {
        Some(text) => {
            // Try to get confidence from KnowledgeStore
            let knowledge_store = KnowledgeStore::new(pool.inner().clone());

            // Get workspace name for entity_id lookup
            let workspace = workspace_manager
                .get_workspace(&workspace_id)
                .map_err(|e| format!("Failed to get workspace: {}", e))?;

            let entity_id = format!("onboarding:database_overview:{}", workspace.name);

            // Try to get the latest explanation which contains confidence
            let confidence = knowledge_store
                .get_latest_explanation(&workspace_id, &entity_id)
                .ok()
                .flatten()
                .and_then(|data| data.confidence);

            Ok(Some(CachedDatabaseOverview {
                overview: text,
                confidence,
            }))
        }
        None => Ok(None),
    }
}
