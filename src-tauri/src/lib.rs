pub mod adapters;
pub mod ai;
mod commands;
pub mod database;
mod plugins;
pub mod services;
pub mod skills;
pub mod skills_embedded;

use std::sync::Arc;

use tauri::Manager;

use crate::database::connection_manager::ConnectionManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(plugins::logging::build().build())
        .setup(|app| {
            plugins::logging::init(app);

            // Initialize Stronghold with Argon2 password hashing
            // Resolve app local data directory for salt file
            let app_local_data_dir = app
                .path()
                .app_local_data_dir()
                .expect("could not resolve app local data path");

            // Ensure directory exists
            std::fs::create_dir_all(&app_local_data_dir)
                .expect("failed to create app local data directory");

            // Define salt path
            let salt_path = app_local_data_dir.join("salt.txt");

            // Initialize Stronghold with Argon2 password hashing
            app.handle()
                .plugin(tauri_plugin_stronghold::Builder::with_argon2(&salt_path).build())?;

            // Initialize window state plugin
            #[cfg(desktop)]
            plugins::window_state::init(app)?;

            // Initialize autostart plugin
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                None,
            ))?;

            // Initialize store plugin for persistent settings
            app.handle().plugin(tauri_plugin_store::Builder::new().build())?;

            // Initialize database and manage the connection pool
            let pool = database::init(app.handle())?;
            app.manage(pool.clone());

            // Initialize connection manager for database providers
            let connection_manager = Arc::new(ConnectionManager::new());
            app.manage(connection_manager);

            plugins::system_tray::setup(app, &pool)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::settings::get_app_settings,
            commands::settings::update_app_settings,
            commands::settings::set_tray_visible,
            commands::window::close_splashscreen,
            commands::notifications::are_notifications_enabled,
            commands::keychain::keychain_set,
            commands::keychain::keychain_get,
            commands::keychain::keychain_delete,
            commands::keychain::keychain_exists,
            commands::workspace::create_workspace_command,
            commands::workspace::list_workspaces_command,
            commands::workspace::switch_workspace_command,
            commands::workspace::rename_workspace_command,
            commands::workspace::update_workspace_connection_command,
            commands::workspace::delete_workspace_command,
            commands::workspace::test_connection_command,
            commands::workspace::test_ssh_connection_command,
            commands::workspace::disconnect_workspace_command,
            commands::workspace::save_ssh_credentials_command,
            commands::workspace::get_ssh_credentials_command,
            commands::workspace::get_ssh_password_command,
            commands::workspace::get_ssh_passphrase_command,
            commands::workspace::delete_ssh_credentials_command,
            commands::workspace::save_connection_details_command,
            commands::workspace::load_connection_details_command,
            commands::workspace::delete_connection_details_command,
            commands::schema::get_schema_metadata_command,
            commands::schema::get_table_details_command,
            commands::schema::get_relationships_command,
            commands::schema::search_schema_command,
            commands::schema::query_table_command,
            commands::explanation::explain_table_command,
            commands::explanation::get_table_explanation_command,
            commands::explanation::get_cached_table_explanation_offline_command,
            commands::explanation::explain_column_command,
            commands::explanation::explain_relationship_command,
            commands::explanation::explain_query_command,
            commands::explanation::compare_queries_command,
            commands::explanation::explain_collection_command,
            commands::explanation::get_collection_explanation_command,
            commands::onboarding::generate_onboarding_summary_command,
            commands::onboarding::generate_database_overview_command,
            commands::onboarding::generate_all_table_explanations_command,
            commands::onboarding::get_database_overview_command,
            commands::knowledge::save_annotation_command,
            commands::knowledge::get_annotations_command,
            commands::knowledge::clear_cache_command,
            commands::knowledge::get_cache_stats_command,
            commands::file_browser::list_directory,
            commands::file_browser::get_home_directory,
            commands::file_browser::get_common_directories,
            commands::llm::configure_llm_provider_command,
            commands::llm::test_llm_provider_command,
            commands::llm::get_llm_provider_config_command,
            commands::llm::seed_ai_models_command,
            commands::ai_providers::list_ai_providers_command,
            commands::ai_providers::reset_and_seed_models_command,
            commands::ai_providers::list_providers_with_key_status_command,
            commands::ai_providers::get_provider_by_id_command,
            commands::ai_providers::test_provider_connection_command,
            commands::ai_providers::add_custom_model_command,
            commands::ai_providers::delete_model_command,
            commands::ai_providers::reactivate_provider_command,
            commands::ai_providers::update_provider_command,
            commands::ai_providers::add_user_provider_command,
            commands::ai_providers::delete_user_provider_command,
            commands::ai_providers::get_global_default_model_command,
            commands::ai_providers::set_global_default_model_command,
            commands::ollama::discover_ollama_models_command,
            commands::chat::database_chat_command,
            commands::chat::get_available_models_command,
            commands::chat::create_chat_session_command,
            commands::chat::get_chat_session_command,
            commands::chat::list_chat_sessions_command,
            commands::chat::delete_chat_session_command,
            commands::chat::toggle_chat_bookmark_command,
            commands::chat::update_chat_title_command,
            commands::chat::create_chat_tag_command,
            commands::chat::list_chat_tags_command,
            commands::chat::delete_chat_tag_command,
            commands::chat::add_tag_to_session_command,
            commands::chat::remove_tag_from_session_command,
            commands::store::get_store_command,
            commands::store::cache_schema_command,
            commands::store::get_cached_schema_command,
            commands::store::invalidate_schema_command,
            commands::store::is_schema_stale_command,
            // MongoDB-specific commands
            commands::mongodb::parse_mongodb_connection_string_command,
            commands::mongodb::get_collection_details_command,
            commands::mongodb::test_mongodb_connection_command,
            commands::mongodb::get_mongodb_schema_command,
            commands::mongodb::get_mongodb_fields_command,
            commands::mongodb::get_mongodb_relationships_command,
            commands::mongodb::query_collection_documents_command,
            // Skill system commands
            commands::skills::list_available_skills_command,
            commands::skills::get_skill_details_command,
            commands::skills::get_skill_settings_command,
            commands::skills::set_skill_enabled_command,
            commands::skills::update_skill_config_command,
            commands::skills::initialize_skill_defaults_command,
            commands::skills::execute_with_skills_command,
            commands::skills::execute_skill_command,
            commands::skills::reload_skills_command,
            commands::skills::list_skills_by_category_command,
            commands::skills::set_skill_auto_select_command,
            commands::skills::suggest_skills_command,
        ])
        .on_window_event(|window, event| {
            #[cfg(desktop)]
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                plugins::window_state::on_close_requested(window);
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
