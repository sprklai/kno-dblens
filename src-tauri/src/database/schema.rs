// @generated automatically by Diesel CLI.

diesel::table! {
    settings (id) {
        id -> Integer,
        theme -> Text,
        sidebar_expanded -> Integer,
        show_in_tray -> Integer,
        launch_at_login -> Integer,
        enable_logging -> Integer,
        log_level -> Text,
        enable_notifications -> Integer,
        notify_general -> Integer,
        notify_reminders -> Integer,
        notify_updates -> Integer,
        notify_alerts -> Integer,
        notify_activity -> Integer,
        llm_model -> Text,
        use_cloud_llm -> Integer,
        explanation_verbosity -> Text,
    }
}

diesel::table! {
    workspaces (id) {
        id -> Text,
        name -> Text,
        database_type -> Text,
        connection_config -> Text,
        created_at -> Text,
        last_accessed -> Text,
    }
}

diesel::table! {
    schema_snapshots (id) {
        id -> Text,
        workspace_id -> Text,
        fingerprint -> Text,
        snapshot_data -> Text,
        created_at -> Text,
    }
}

diesel::table! {
    explanations (id) {
        id -> Text,
        workspace_id -> Text,
        entity_type -> Text,
        entity_id -> Text,
        explanation -> Text,
        evidence -> Nullable<Text>,
        confidence -> Nullable<Float>,
        fingerprint -> Text,
        created_at -> Text,
    }
}

diesel::table! {
    user_annotations (id) {
        id -> Text,
        workspace_id -> Text,
        entity_id -> Text,
        annotation -> Text,
        created_at -> Text,
    }
}

diesel::joinable!(schema_snapshots -> workspaces (workspace_id));
diesel::joinable!(explanations -> workspaces (workspace_id));
diesel::joinable!(user_annotations -> workspaces (workspace_id));

diesel::allow_tables_to_appear_in_same_query!(
    settings,
    workspaces,
    schema_snapshots,
    explanations,
    user_annotations,
);

