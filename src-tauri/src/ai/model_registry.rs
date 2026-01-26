/// AI Model Registry
///
/// This module reads model definitions from models.json at compile time.
/// The JSON file is the single source of truth for all AI model configurations.
///
/// To add/update models:
/// 1. Edit models.json at the project root
/// 2. Rebuild the Rust backend (cargo build)
/// 3. Run the seed command or let it auto-seed on startup
///
/// No migration needed!

use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::database::models::ai_provider::NewAIModel;
use crate::database::schema::ai_models;
use crate::database::DbPool;

/// Embedded models.json (included at compile time)
const MODELS_JSON: &str = include_str!("../../../models.json");

/// Standard AI model definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StandardModel {
    pub id: String,
    pub provider_id: String,
    pub model_id: String,
    pub display_name: String,
    pub context_limit: i32,
}

/// Model definition from JSON
#[derive(Debug, Clone, Deserialize)]
struct JsonModel {
    id: String,
    #[serde(rename = "displayName")]
    display_name: String,
    #[serde(rename = "contextLimit")]
    context_limit: i32,
}

/// Provider definition from JSON
#[derive(Debug, Clone, Deserialize)]
struct JsonProvider {
    name: String,
    #[serde(rename = "baseUrl")]
    base_url: String,
    #[serde(rename = "requiresApiKey")]
    requires_api_key: bool,
    models: Vec<JsonModel>,
}

/// Get all standard models for all providers from models.json
pub fn get_all_standard_models() -> Vec<StandardModel> {
    let mut models = Vec::new();

    // Parse the embedded JSON
    let json_value: Value = match serde_json::from_str(MODELS_JSON) {
        Ok(v) => v,
        Err(e) => {
            eprintln!("[ModelRegistry] Failed to parse models.json: {}", e);
            return models;
        }
    };

    // Iterate over each provider in the JSON
    if let Some(obj) = json_value.as_object() {
        for (provider_id, provider_value) in obj {
            // Parse provider definition
            let provider: JsonProvider = match serde_json::from_value(provider_value.clone()) {
                Ok(p) => p,
                Err(e) => {
                    eprintln!(
                        "[ModelRegistry] Failed to parse provider '{}': {}",
                        provider_id, e
                    );
                    continue;
                }
            };

            // Convert each model to StandardModel
            for model_def in provider.models {
                // Generate a unique ID for the model
                let model_id_for_db = format!("{}_{}", provider_id, model_def.id.replace('/', "-"));

                models.push(StandardModel {
                    id: model_id_for_db,
                    provider_id: provider_id.clone(),
                    model_id: model_def.id,
                    display_name: model_def.display_name,
                    context_limit: model_def.context_limit,
                });
            }
        }
    }

    models
}

/// Seed all standard models into the database
///
/// This function inserts all standard models from models.json into the database.
/// It uses INSERT OR IGNORE to skip models that already exist.
///
/// Returns the number of models that were actually inserted.
pub fn seed_standard_models(pool: &DbPool) -> Result<usize, String> {
    let mut conn = pool
        .get()
        .map_err(|e| format!("Failed to get database connection: {}", e))?;

    let standard_models = get_all_standard_models();
    let mut inserted_count = 0;

    for model in standard_models {
        let new_model = NewAIModel::new(
            model.id,
            &model.provider_id,
            &model.model_id,
            &model.display_name,
            Some(model.context_limit),
            false, // is_custom
        );

        let result = diesel::insert_into(ai_models::table)
            .values(&new_model)
            .execute(&mut conn);

        match result {
            Ok(_) => {
                println!(
                    "[ModelRegistry] Seeded model: {} ({})",
                    model.display_name, model.model_id
                );
                inserted_count += 1;
            }
            Err(diesel::result::Error::DatabaseError(
                diesel::result::DatabaseErrorKind::UniqueViolation,
                _,
            )) => {
                // Model already exists, skip it
                continue;
            }
            Err(e) => {
                println!(
                    "[ModelRegistry] Warning: Failed to insert model {}: {}",
                    model.model_id, e
                );
            }
        }
    }

    Ok(inserted_count)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_get_all_standard_models() {
        let models = get_all_standard_models();
        assert!(!models.is_empty(), "Should have standard models");

        // Check that each model has required fields
        for model in &models {
            assert!(!model.id.is_empty());
            assert!(!model.provider_id.is_empty());
            assert!(!model.model_id.is_empty());
            assert!(!model.display_name.is_empty());
            assert!(model.context_limit > 0);
        }
    }

    #[test]
    fn test_models_json_valid() {
        // Verify that models.json can be parsed
        let json_value: Value = serde_json::from_str(MODELS_JSON)
            .expect("models.json should be valid JSON");

        let obj = json_value.as_object()
            .expect("models.json should be an object");

        // Check that we have the expected providers
        assert!(obj.contains_key("openai"));
        assert!(obj.contains_key("anthropic"));
        assert!(obj.contains_key("gemini"));
        assert!(obj.contains_key("openrouter"));
        assert!(obj.contains_key("vercel-ai-gateway"));
        assert!(obj.contains_key("ollama"));
    }

    #[test]
    fn test_openai_models_present() {
        let models = get_all_standard_models();
        let openai_models: Vec<_> = models
            .iter()
            .filter(|m| m.provider_id == "openai")
            .collect();

        assert!(!openai_models.is_empty(), "Should have OpenAI models");
        assert!(openai_models.iter().all(|m| m.provider_id == "openai"));
    }

    #[test]
    fn test_anthropic_models_present() {
        let models = get_all_standard_models();
        let anthropic_models: Vec<_> = models
            .iter()
            .filter(|m| m.provider_id == "anthropic")
            .collect();

        assert!(!anthropic_models.is_empty(), "Should have Anthropic models");
        assert!(anthropic_models.iter().all(|m| m.provider_id == "anthropic"));
    }

    #[test]
    fn test_gemini_models_present() {
        let models = get_all_standard_models();
        let gemini_models: Vec<_> = models
            .iter()
            .filter(|m| m.provider_id == "gemini")
            .collect();

        assert!(!gemini_models.is_empty(), "Should have Gemini models");
        assert!(gemini_models.iter().all(|m| m.provider_id == "gemini"));
    }

    #[test]
    fn test_openrouter_models_present() {
        let models = get_all_standard_models();
        let openrouter_models: Vec<_> = models
            .iter()
            .filter(|m| m.provider_id == "openrouter")
            .collect();

        assert!(!openrouter_models.is_empty(), "Should have OpenRouter models");
        assert!(openrouter_models.iter().all(|m| m.provider_id == "openrouter"));
        // OpenRouter models use provider/model format
        assert!(openrouter_models.iter().all(|m| m.model_id.contains('/')));
    }

    #[test]
    fn test_vercel_gateway_models_present() {
        let models = get_all_standard_models();
        let vercel_models: Vec<_> = models
            .iter()
            .filter(|m| m.provider_id == "vercel-ai-gateway")
            .collect();

        assert!(!vercel_models.is_empty(), "Should have Vercel AI Gateway models");
        assert!(vercel_models.iter().all(|m| m.provider_id == "vercel-ai-gateway"));
        // Vercel models use provider/model format
        assert!(vercel_models.iter().all(|m| m.model_id.contains('/')));
    }
}
