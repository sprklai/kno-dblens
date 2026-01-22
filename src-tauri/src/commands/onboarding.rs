use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::State;

use crate::ai::agents::onboarding_agent::OnboardingAgent;
use crate::ai::providers::vercel_gateway::{VercelAIGatewayConfig, VercelAIGatewayProvider};
use crate::database::metadata::DatabaseType;
use crate::database::provider::DatabaseProvider;
use crate::database::providers::sqlite::SQLiteProvider;
use crate::database::DbPool;
use crate::services::credential_store::{CredentialStore, CredentialType};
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
#[tauri::command]
pub async fn generate_onboarding_summary_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<OnboardingSummary, String> {
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Connect to the database
    let mut provider = SQLiteProvider::new();
    provider
        .connect(workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let provider_arc: Arc<dyn DatabaseProvider> = Arc::new(provider);
    let introspection_service = IntrospectionService::new(provider_arc.clone());

    // Analyze schema
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Generate fingerprint
    let fingerprint = FingerprintService::compute_fingerprint(&schema_snapshot);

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

    // Create onboarding agent with knowledge store
    let onboarding_agent = OnboardingAgent::with_knowledge_store(
        llm_provider,
        knowledge_store,
    );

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
