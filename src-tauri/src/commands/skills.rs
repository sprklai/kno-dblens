//! Tauri commands for the skill system.
//!
//! These commands expose skill functionality to the frontend.

use std::sync::Arc;
use tauri::State;

use crate::adapters::KnoAdapter;
use crate::ai::providers::create_provider_from_db;
use crate::database::connection_manager::ConnectionManager;
use crate::database::DbPool;
use crate::skills::{
    SelectionContext, SkillEngine, SkillInfo, SkillLoader, SkillOutput, SkillRegistry,
    SkillSettings, SkillSettingsService, SkillUserConfig,
};

/// List all available skills.
#[tauri::command]
pub async fn list_available_skills_command(
    _pool: State<'_, DbPool>,
) -> Result<Vec<SkillInfo>, String> {
    let loader = Arc::new(SkillLoader::new(None, None));
    let registry = Arc::new(SkillRegistry::new(loader));

    registry
        .initialize()
        .await
        .map_err(|e| format!("Failed to initialize skill registry: {}", e))?;

    Ok(registry.get_skill_infos())
}

/// Get detailed information about a specific skill.
#[tauri::command]
pub async fn get_skill_details_command(
    skill_id: String,
    _pool: State<'_, DbPool>,
) -> Result<crate::skills::SkillDefinition, String> {
    let loader = Arc::new(SkillLoader::new(None, None));
    let registry = Arc::new(SkillRegistry::new(loader));

    registry
        .initialize()
        .await
        .map_err(|e| format!("Failed to initialize skill registry: {}", e))?;

    registry
        .get(&skill_id)
        .ok_or_else(|| format!("Skill not found: {}", skill_id))
}

/// Get skill settings for a workspace.
#[tauri::command]
pub async fn get_skill_settings_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<SkillSettings, String> {
    let service = SkillSettingsService::new(pool.inner().clone());
    service
        .get_settings(&workspace_id)
        .map_err(|e| format!("Failed to get skill settings: {}", e))
}

/// Set whether a skill is enabled for a workspace.
#[tauri::command]
pub async fn set_skill_enabled_command(
    workspace_id: String,
    skill_id: String,
    enabled: bool,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let service = SkillSettingsService::new(pool.inner().clone());
    service
        .set_skill_enabled(&workspace_id, &skill_id, enabled)
        .map_err(|e| format!("Failed to update skill setting: {}", e))
}

/// Update skill configuration for a workspace.
#[tauri::command]
pub async fn update_skill_config_command(
    workspace_id: String,
    skill_id: String,
    enabled: bool,
    priority_override: Option<i32>,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let service = SkillSettingsService::new(pool.inner().clone());
    let config = SkillUserConfig {
        enabled,
        priority_override,
    };
    service
        .update_skill_config(&workspace_id, &skill_id, config)
        .map_err(|e| format!("Failed to update skill config: {}", e))
}

/// Initialize default skill settings for a workspace.
#[tauri::command]
pub async fn initialize_skill_defaults_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let loader = Arc::new(SkillLoader::new(None, None));
    let registry = Arc::new(SkillRegistry::new(loader));

    registry
        .initialize()
        .await
        .map_err(|e| format!("Failed to initialize skill registry: {}", e))?;

    // Get skills that are enabled by default
    let default_enabled: Vec<String> = registry
        .list_all()
        .into_iter()
        .filter(|s| s.feature.default_enabled)
        .map(|s| s.id)
        .collect();

    let service = SkillSettingsService::new(pool.inner().clone());
    service
        .initialize_defaults(&workspace_id, &default_enabled)
        .map_err(|e| format!("Failed to initialize defaults: {}", e))
}

/// Execute a request using the skill system.
#[tauri::command]
pub async fn execute_with_skills_command(
    workspace_id: String,
    request: String,
    entity_type: Option<String>,
    task_hint: Option<String>,
    provider_id: String,
    api_key: String,
    connection_manager: State<'_, Arc<ConnectionManager>>,
    pool: State<'_, DbPool>,
) -> Result<SkillOutput, String> {
    // Get workspace config to get database type
    use crate::database::schema::workspaces::dsl;
    use diesel::prelude::*;

    let mut conn = pool
        .get()
        .map_err(|e| format!("Failed to get DB connection: {}", e))?;

    let workspace: (String, String) = dsl::workspaces
        .filter(dsl::id.eq(&workspace_id))
        .select((dsl::database_type, dsl::connection_config))
        .first(&mut conn)
        .map_err(|e| format!("Workspace not found: {}", e))?;

    let database_type = workspace.0;

    // Get enabled skills for this workspace
    let settings_service = SkillSettingsService::new(pool.inner().clone());
    let settings = settings_service
        .get_settings(&workspace_id)
        .map_err(|e| format!("Failed to get skill settings: {}", e))?;

    // Build selection context
    let context = SelectionContext {
        request: request.clone(),
        database_type: Some(database_type.clone()),
        entity_type,
        task_hint,
        available_context: vec![
            "database_type".to_string(),
            "schema".to_string(),
            "workspace_id".to_string(),
        ],
        enabled_skills: settings.enabled_skills,
    };

    // Create adapter
    let adapter = Arc::new(
        KnoAdapter::new(connection_manager.inner().clone(), workspace_id.clone())
            .with_database_type(&database_type),
    );

    // Create skill engine
    let loader = Arc::new(SkillLoader::new(None, None));
    let registry = Arc::new(SkillRegistry::new(loader));

    registry
        .initialize()
        .await
        .map_err(|e| format!("Failed to initialize skill registry: {}", e))?;

    let engine = SkillEngine::new(adapter, registry);

    // Create LLM provider
    let llm_provider = create_provider_from_db(pool.inner(), &provider_id, &api_key)
        .await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    // Execute
    engine
        .execute(&request, context, llm_provider)
        .await
        .map_err(|e| format!("Skill execution failed: {}", e))
}

/// Execute a specific skill by ID.
#[tauri::command]
pub async fn execute_skill_command(
    workspace_id: String,
    skill_id: String,
    request: String,
    provider_id: String,
    api_key: String,
    connection_manager: State<'_, Arc<ConnectionManager>>,
    pool: State<'_, DbPool>,
) -> Result<SkillOutput, String> {
    // Get workspace config
    use crate::database::schema::workspaces::dsl;
    use diesel::prelude::*;

    let mut conn = pool
        .get()
        .map_err(|e| format!("Failed to get DB connection: {}", e))?;

    let database_type: String = dsl::workspaces
        .filter(dsl::id.eq(&workspace_id))
        .select(dsl::database_type)
        .first(&mut conn)
        .map_err(|e| format!("Workspace not found: {}", e))?;

    // Create adapter
    let adapter = Arc::new(
        KnoAdapter::new(connection_manager.inner().clone(), workspace_id.clone())
            .with_database_type(&database_type),
    );

    // Create skill engine
    let loader = Arc::new(SkillLoader::new(None, None));
    let registry = Arc::new(SkillRegistry::new(loader));

    registry
        .initialize()
        .await
        .map_err(|e| format!("Failed to initialize skill registry: {}", e))?;

    let engine = SkillEngine::new(adapter, registry);

    // Create LLM provider
    let llm_provider = create_provider_from_db(pool.inner(), &provider_id, &api_key)
        .await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    // Execute
    engine
        .execute_skill(&skill_id, &request, llm_provider)
        .await
        .map_err(|e| format!("Skill execution failed: {}", e))
}

/// Reload skills from all sources.
#[tauri::command]
pub async fn reload_skills_command() -> Result<(), String> {
    let loader = Arc::new(SkillLoader::new(None, None));
    let registry = Arc::new(SkillRegistry::new(loader));

    registry
        .reload()
        .await
        .map_err(|e| format!("Failed to reload skills: {}", e))
}

/// List skills grouped by category.
#[tauri::command]
pub async fn list_skills_by_category_command() -> Result<std::collections::HashMap<String, Vec<SkillInfo>>, String> {
    let loader = Arc::new(SkillLoader::new(None, None));
    let registry = Arc::new(SkillRegistry::new(loader));

    registry
        .initialize()
        .await
        .map_err(|e| format!("Failed to initialize skill registry: {}", e))?;

    let all_skills = registry.get_skill_infos();
    let mut by_category: std::collections::HashMap<String, Vec<SkillInfo>> =
        std::collections::HashMap::new();

    for skill in all_skills {
        by_category
            .entry(skill.category.clone())
            .or_insert_with(Vec::new)
            .push(skill);
    }

    Ok(by_category)
}

/// Toggle auto-select mode for a workspace.
#[tauri::command]
pub async fn set_skill_auto_select_command(
    workspace_id: String,
    auto_select: bool,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let service = SkillSettingsService::new(pool.inner().clone());
    service
        .set_auto_select(&workspace_id, auto_select)
        .map_err(|e| format!("Failed to update auto-select: {}", e))
}
