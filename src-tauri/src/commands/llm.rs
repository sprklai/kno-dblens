use serde::{Deserialize, Serialize};
use tauri::State;

use crate::ai::providers::vercel_gateway::{VercelAIGatewayConfig, VercelAIGatewayProvider};
use crate::ai::provider::LLMProvider;
use crate::ai::types::{CompletionRequest, Message};
use crate::database::models::settings::SettingsUpdate;
use crate::database::{DbError, DbPool};
use crate::services::credential_store::{CredentialStore, CredentialType};
use crate::services::settings::update_settings;

/// LLM provider configuration
#[derive(Debug, Serialize, Deserialize)]
pub struct LLMProviderConfig {
    pub api_key: String,
    pub model: String,
}

/// Test result for LLM provider
#[derive(Debug, Serialize, Deserialize)]
pub struct TestResult {
    pub success: bool,
    pub message: String,
    pub model: Option<String>,
}

/// Configure the LLM provider (save API key and model preference)
#[tauri::command]
pub fn configure_llm_provider_command(
    pool: State<'_, DbPool>,
    config: LLMProviderConfig,
) -> Result<(), String> {
    // Store API key in OS keychain
    let credential_store = CredentialStore::new();
    credential_store
        .save_credentials(CredentialType::VercelAIGateway, "default", &config.api_key)
        .map_err(|e| format!("Failed to save API key: {}", e))?;

    // Store model preference in database
    let mut conn = pool.get().map_err(|e| format!("Database error: {}", e))?;
    let settings_update = SettingsUpdate {
        llm_model: Some(config.model),
        ..Default::default()
    };
    update_settings(&mut conn, settings_update)
        .map_err(|e| format!("Failed to save model preference: {}", e))?;

    Ok(())
}

/// Test the LLM provider connection
#[tauri::command]
pub async fn test_llm_provider_command(config: LLMProviderConfig) -> Result<TestResult, String> {
    // Create a temporary provider instance
    let provider_config = VercelAIGatewayConfig::new(&config.api_key)
        .with_default_model(&config.model);
    
    let provider = VercelAIGatewayProvider::new(provider_config)
        .map_err(|e| format!("Failed to create provider: {}", e))?;

    // Make a simple test request
    let request = CompletionRequest::new(
        &config.model,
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
        Err(DbError::Provider(msg)) if msg.contains("404") => {
            Ok(TestResult {
                success: false,
                message: format!("Model '{}' not found or not accessible.", config.model),
                model: None,
            })
        }
        Err(e) => Ok(TestResult {
            success: false,
            message: format!("Connection failed: {}", e),
            model: None,
        }),
    }
}

/// Get the current LLM provider configuration
#[tauri::command]
pub fn get_llm_provider_config_command(
    pool: State<'_, DbPool>,
) -> Result<LLMProviderConfig, String> {
    // Get API key from OS keychain
    let credential_store = CredentialStore::new();
    let api_key = credential_store
        .get_credentials(CredentialType::VercelAIGateway, "default")
        .unwrap_or_default(); // Return empty string if not configured

    // Get model preference from database
    let mut conn = pool.get().map_err(|e| format!("Database error: {}", e))?;
    let settings = crate::services::settings::get_settings(&mut conn)
        .map_err(|e| format!("Failed to load settings: {}", e))?;

    Ok(LLMProviderConfig {
        api_key,
        model: settings.llm_model,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_llm_provider_config_serialization() {
        let config = LLMProviderConfig {
            api_key: "test-key".to_string(),
            model: "anthropic/claude-sonnet-4.5".to_string(),
        };

        let json = serde_json::to_string(&config).unwrap();
        let deserialized: LLMProviderConfig = serde_json::from_str(&json).unwrap();

        assert_eq!(deserialized.api_key, "test-key");
        assert_eq!(deserialized.model, "anthropic/claude-sonnet-4.5");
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
