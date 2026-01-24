use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::ai::providers::{create_provider, ProviderType};
use crate::ai::types::{CompletionRequest, Message};
use crate::database::models::ai_provider::{AIModel, AIModelData, AIProvider, AIProviderData, NewAIModel, ProviderWithModels};
use crate::database::models::settings::SettingsUpdate;
use crate::database::{DbError, DbPool};
use crate::database::schema::{ai_models, ai_providers};
use crate::services::settings::update_settings;

/// LLM provider configuration (for testing only - API keys are stored in Stronghold)
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LLMProviderConfig {
    pub provider_id: String,
    pub model_id: String,
    pub api_key: String,
}

/// Test result for LLM provider
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestResult {
    pub success: bool,
    pub message: String,
    pub model: Option<String>,
}

/// Configure the LLM provider (save provider and model preference to database)
/// API keys are now stored in Stronghold on the frontend
#[tauri::command]
pub fn configure_llm_provider_command(
    pool: State<'_, DbPool>,
    provider_id: String,
    model_id: String,
) -> Result<(), String> {
    // Store provider_id/model_id preference in database
    let mut conn = pool.get().map_err(|e| format!("Database error: {}", e))?;
    let settings_update = SettingsUpdate {
        llm_model: Some(format!("{}/{}", provider_id, model_id)),
        ..Default::default()
    };
    update_settings(&mut conn, settings_update)
        .map_err(|e| format!("Failed to save provider/model preference: {}", e))?;

    Ok(())
}

/// Get the current LLM provider configuration
/// Returns both provider_id and model_id
#[tauri::command]
pub fn get_llm_provider_config_command(
    pool: State<'_, DbPool>,
) -> Result<LLMProviderConfigResponse, String> {
    // Get model preference from database (format: "provider_id/model_id")
    let mut conn = pool.get().map_err(|e| format!("Database error: {}", e))?;
    let settings = crate::services::settings::get_settings(&mut conn)
        .map_err(|e| format!("Failed to load settings: {}", e))?;

    // Parse the llm_model which is in format "provider_id/model_id"
    let parts: Vec<&str> = settings.llm_model.split('/').collect();
    let (provider_id, model_id) = if parts.len() >= 2 {
        // New format: "provider_id/model_id"
        (parts[0].to_string(), parts[1].to_string())
    } else {
        // Legacy format (just model_id) - default to vercel-ai-gateway
        ("vercel-ai-gateway".to_string(), settings.llm_model.clone())
    };

    Ok(LLMProviderConfigResponse {
        provider_id,
        model_id,
    })
}

/// Response for get_llm_provider_config_command
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LLMProviderConfigResponse {
    pub provider_id: String,
    pub model_id: String,
}

/// Test the LLM provider connection
#[tauri::command]
pub async fn test_llm_provider_command(config: LLMProviderConfig) -> Result<TestResult, String> {
    // Parse provider type
    let provider_type = ProviderType::from_id(&config.provider_id)
        .ok_or_else(|| format!("Unknown provider: {}", config.provider_id))?;

    // Create a temporary provider instance
    let provider = create_provider(
        provider_type,
        &config.api_key,
        None, // Use default base_url from provider config
        Some(&config.model_id),
    )
    .map_err(|e| format!("Failed to create provider: {}", e))?;

    // Make a simple test request
    let request = CompletionRequest::new(
        &config.model_id,
        vec![Message::user("Say 'test successful' if you can read this.")],
    )
    .with_max_tokens(20);

    match provider.complete(request).await {
        Ok(response) => Ok(TestResult {
            success: true,
            message: format!("Connection successful! Model: {}", response.model),
            model: Some(response.model),
        }),
        Err(DbError::Provider(msg)) if msg.contains("401") || msg.contains("403") => {
            Ok(TestResult {
                success: false,
                message: "Invalid API key. Please check your credentials.".to_string(),
                model: None,
            })
        }
        Err(DbError::Provider(msg)) if msg.contains("404") => Ok(TestResult {
            success: false,
            message: format!("Model '{}' not found or not accessible.", config.model_id),
            model: None,
        }),
        Err(e) => Ok(TestResult {
            success: false,
            message: format!("Connection failed: {}", e),
            model: None,
        }),
    }
}

/// Add a custom model to the database
#[tauri::command]
pub fn add_custom_model_command(
    pool: State<'_, DbPool>,
    provider_id: String,
    model_id: String,
    display_name: String,
) -> Result<(), String> {
    let mut conn = pool.get().map_err(|e| format!("Database error: {}", e))?;

    // Generate a unique ID for the custom model
    let custom_model_id = format!("custom-{}-{}", provider_id, model_id.replace('/', "-"));

    // Create and insert the new custom model
    let new_model = NewAIModel::custom(
        &custom_model_id,
        &provider_id,
        &model_id,
        &display_name,
    );

    diesel::insert_into(ai_models::table)
        .values(&new_model)
        .execute(&mut conn)
        .map_err(|e| format!("Failed to add custom model: {}", e))?;

    Ok(())
}

/// Delete a model from the database
#[tauri::command]
pub fn delete_model_command(
    pool: State<'_, DbPool>,
    model_id: String,
) -> Result<(), String> {
    let mut conn = pool.get().map_err(|e| format!("Database error: {}", e))?;

    // Only allow deleting custom models (not built-in ones)
    let model = ai_models::table
        .filter(ai_models::id.eq(&model_id))
        .first::<AIModel>(&mut conn)
        .optional()
        .map_err(|e| format!("Failed to find model: {}", e))?;

    match model {
        Some(m) => {
            // Check if it's a custom model
            let is_custom = m.is_custom == 1;
            if !is_custom {
                return Err("Cannot delete built-in models".to_string());
            }

            // Delete the model
            diesel::delete(ai_models::table.filter(ai_models::id.eq(&model_id)))
                .execute(&mut conn)
                .map_err(|e| format!("Failed to delete model: {}", e))?;

            Ok(())
        }
        None => Err("Model not found".to_string()),
    }
}

/// List all providers with their associated models
#[tauri::command]
pub fn list_providers_and_models_command(
    pool: State<'_, DbPool>,
) -> Result<Vec<ProviderWithModels>, String> {
    let mut conn = pool.get().map_err(|e| format!("Database error: {}", e))?;

    // Get all active providers
    let providers = ai_providers::table
        .filter(ai_providers::is_active.eq(1))
        .load::<AIProvider>(&mut conn)
        .map_err(|e| format!("Failed to load providers: {}", e))?;

    let mut result = Vec::new();

    // For each provider, get its active models
    for provider in providers {
        let models = ai_models::table
            .filter(ai_models::provider_id.eq(&provider.id))
            .filter(ai_models::is_active.eq(1))
            .load::<AIModel>(&mut conn)
            .map_err(|e| format!("Failed to load models: {}", e))?;

        let provider_data = AIProviderData::from(provider.clone());
        let models_data: Vec<AIModelData> = models.into_iter().map(AIModelData::from).collect();

        result.push(ProviderWithModels::new(provider_data, models_data));
    }

    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_llm_provider_config_serialization() {
        let config = LLMProviderConfig {
            provider_id: "vercel-ai-gateway".to_string(),
            model_id: "anthropic/claude-sonnet-4.5".to_string(),
            api_key: "test-key".to_string(),
        };

        let json = serde_json::to_string(&config).unwrap();
        let deserialized: LLMProviderConfig = serde_json::from_str(&json).unwrap();

        assert_eq!(deserialized.provider_id, "vercel-ai-gateway");
        assert_eq!(deserialized.model_id, "anthropic/claude-sonnet-4.5");
        assert_eq!(deserialized.api_key, "test-key");
    }

    #[test]
    fn test_llm_provider_config_response_serialization() {
        let response = LLMProviderConfigResponse {
            provider_id: "openrouter".to_string(),
            model_id: "anthropic/claude-3.5-sonnet".to_string(),
        };

        let json = serde_json::to_string(&response).unwrap();
        let deserialized: LLMProviderConfigResponse = serde_json::from_str(&json).unwrap();

        assert_eq!(deserialized.provider_id, "openrouter");
        assert_eq!(deserialized.model_id, "anthropic/claude-3.5-sonnet");
    }

    #[test]
    fn test_test_result_serialization() {
        let result = TestResult {
            success: true,
            message: "Test successful".to_string(),
            model: Some("gpt-4".to_string()),
        };

        let json = serde_json::to_string(&result).unwrap();
        let deserialized: TestResult = serde_json::from_str(&json).unwrap();

        assert_eq!(deserialized.success, true);
        assert_eq!(deserialized.message, "Test successful");
        assert_eq!(deserialized.model, Some("gpt-4".to_string()));
    }
}
