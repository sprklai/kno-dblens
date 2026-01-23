pub mod ai;
mod commands;
pub mod database;
mod plugins;
pub mod services;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(plugins::logging::build().build())
        .plugin(
            tauri_plugin_stronghold::Builder::new(|password| {
                use argon2::{hash_raw, Config, Variant, Version};
                let config = Config {
                    lanes: 4,
                    mem_cost: 10_000,
                    time_cost: 10,
                    variant: Variant::Argon2id,
                    version: Version::Version13,
                    ..Default::default()
                };
                let salt = b"dblens-salt";
                let key = hash_raw(password.as_ref(), salt, &config)
                    .expect("failed to hash password");
                key.to_vec()
            })
            .build(),
        )
        .setup(|app| {
            plugins::logging::init(app);

            // Initialize window state plugin
            #[cfg(desktop)]
            plugins::window_state::init(app)?;

            // Initialize autostart plugin
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                None,
            ))?;

            // Initialize database and manage the connection pool
            let pool = database::init(app.handle())?;
            app.manage(pool.clone());

            plugins::system_tray::setup(app, &pool)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::settings::get_app_settings,
            commands::settings::update_app_settings,
            commands::settings::set_tray_visible,
            commands::window::close_splashscreen,
            commands::notifications::are_notifications_enabled,
            commands::workspace::create_workspace_command,
            commands::workspace::list_workspaces_command,
            commands::workspace::switch_workspace_command,
            commands::workspace::rename_workspace_command,
            commands::workspace::delete_workspace_command,
            commands::workspace::test_connection_command,
            commands::workspace::test_ssh_connection_command,
            commands::workspace::disconnect_workspace_command,
            commands::schema::get_schema_metadata_command,
            commands::schema::get_table_details_command,
            commands::schema::get_relationships_command,
            commands::schema::search_schema_command,
            commands::schema::query_table_command,
            commands::explanation::explain_table_command,
            commands::explanation::get_table_explanation_command,
            commands::explanation::explain_column_command,
            commands::explanation::explain_relationship_command,
            commands::explanation::explain_query_command,
            commands::explanation::compare_queries_command,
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
