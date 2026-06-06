//! End-to-end integration tests for SQLite database connection flow.
//!
//! These tests use the Docker-generated test database to verify:
//! - SQLite connection lifecycle
//! - Schema introspection accuracy
//! - Schema change detection via fingerprinting
//! - Explanation caching with KnowledgeStore
//! - Relationship detection (explicit and implicit)

use std::path::PathBuf;
use std::sync::Arc;

use local_ts_lib::services::workspace::{Workspace, WorkspaceManager};
use local_ts_lib::services::knowledge_store::{EntityType, ExplanationData, KnowledgeStore};
use local_ts_lib::services::schema_fingerprint::{FingerprintService, SchemaFingerprint};
use local_ts_lib::services::schema_snapshot::SchemaSnapshot;
use local_ts_lib::database::config::{ConnectionConfig, SQLiteConfig};
use local_ts_lib::database::provider::DatabaseProvider;
use local_ts_lib::database::providers::sqlite::SQLiteProvider;
use local_ts_lib::services::introspection::IntrospectionService;

/// Path to the Docker-generated test database
const TEST_DB_PATH: &str = "../sqlite/test-data/test_introspection.db";

/// Setup helper: Check if test database exists
fn test_db_exists() -> bool {
    PathBuf::from(TEST_DB_PATH).exists()
}

/// Setup helper: Create a test workspace manager
fn setup_workspace_manager() -> WorkspaceManager {
    use diesel::r2d2::{self, ConnectionManager};
    use diesel::sqlite::SqliteConnection;
    use diesel_migrations::MigrationHarness;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::time::Duration;

    // Use a unique database name for each test pool to avoid conflicts
    static TEST_ID: AtomicUsize = AtomicUsize::new(0);
    let id = TEST_ID.fetch_add(1, Ordering::SeqCst);

    // Use a unique named in-memory database that persists across connections
    let db_name = format!("file:test_db_{}?mode=memory&cache=shared", id);
    let manager = ConnectionManager::<SqliteConnection>::new(&db_name);
    let pool = r2d2::Pool::builder()
        .max_size(5)
        .connection_timeout(Duration::from_secs(60))
        .build(manager)
        .expect("Failed to create pool");

    // Run migrations
    let mut conn = pool.get().expect("Failed to get connection");
    conn.run_pending_migrations(local_ts_lib::database::MIGRATIONS)
        .expect("Failed to run migrations");
    drop(conn);

    WorkspaceManager::new(pool)
}

/// Setup helper: Create a test knowledge store
fn setup_knowledge_store() -> Arc<KnowledgeStore> {
    use diesel::r2d2::{self, ConnectionManager};
    use diesel::sqlite::SqliteConnection;
    use diesel_migrations::MigrationHarness;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::time::Duration;

    // Use a unique database name for each test pool to avoid conflicts
    static TEST_ID: AtomicUsize = AtomicUsize::new(0);
    let id = TEST_ID.fetch_add(1, Ordering::SeqCst);

    // Use a unique named in-memory database that persists across connections
    let db_name = format!("file:test_db_{}?mode=memory&cache=shared", id);
    let manager = ConnectionManager::<SqliteConnection>::new(&db_name);
    let pool = r2d2::Pool::builder()
        .max_size(5)
        .connection_timeout(Duration::from_secs(60))
        .build(manager)
        .expect("Failed to create pool");

    // Run migrations
    let mut conn = pool.get().expect("Failed to get connection");
    conn.run_pending_migrations(local_ts_lib::database::MIGRATIONS)
        .expect("Failed to run migrations");
    drop(conn);

    Arc::new(KnowledgeStore::new(pool))
}

#[tokio::test]
#[ignore = "Requires Docker test database"]
async fn test_sqlite_connection_and_introspection() {
    if !test_db_exists() {
        eprintln!("Skipping test: Test database not found at {}", TEST_DB_PATH);
        eprintln!("Run: cd dockertests && ./compose.sh sqlite up");
        return;
    }

    // Connect to test database
    let config = ConnectionConfig::SQLite(SQLiteConfig {
        path: PathBuf::from(TEST_DB_PATH),
        read_only: true,
    });

    let mut provider = SQLiteProvider::new();
    provider
        .connect(config.clone())
        .await
        .expect("Failed to connect to test database");

    // Verify connection
    let is_connected = provider.test_connection().await.unwrap();
    assert!(is_connected, "Connection test should return true");

    // Get tables
    let tables = provider.get_tables().await.expect("Failed to get tables");
    assert_eq!(tables.len(), 11, "Expected 11 tables in test database");

    // Verify expected tables exist
    let table_names: Vec<&str> = tables.iter().map(|t| t.name.as_str()).collect();
    assert!(table_names.contains(&"users"), "Should have 'users' table");
    assert!(table_names.contains(&"posts"), "Should have 'posts' table");
    assert!(table_names.contains(&"comments"), "Should have 'comments' table");
    assert!(table_names.contains(&"user_roles"), "Should have 'user_roles' table");
    assert!(table_names.contains(&"post_tags"), "Should have 'post_tags' table");
    assert!(table_names.contains(&"settings"), "Should have 'settings' table");
    assert!(table_names.contains(&"feature_flags"), "Should have 'feature_flags' table");
    assert!(table_names.contains(&"audit_logs"), "Should have 'audit_logs' table");
    assert!(table_names.contains(&"user_activity_log"), "Should have 'user_activity_log' table");
    assert!(table_names.contains(&"roles"), "Should have 'roles' table");
    assert!(table_names.contains(&"tags"), "Should have 'tags' table");

    provider
        .disconnect()
        .await
        .expect("Failed to disconnect");
}

#[tokio::test]
#[ignore = "Requires Docker test database"]
async fn test_schema_introspection_with_enrichment() {
    if !test_db_exists() {
        eprintln!("Skipping test: Test database not found");
        return;
    }

    let config = ConnectionConfig::SQLite(SQLiteConfig {
        path: PathBuf::from(TEST_DB_PATH),
        read_only: true,
    });

    let mut provider = SQLiteProvider::new();
    provider
        .connect(config)
        .await
        .expect("Failed to connect");

    let provider_arc = Arc::new(provider);
    let service = IntrospectionService::new(provider_arc.clone());

    let snapshot = service
        .analyze_schema()
        .await
        .expect("Failed to analyze schema");

    // Verify table counts
    assert_eq!(snapshot.tables.len(), 11, "Expected 11 tables");

    // Verify table role detection
    use local_ts_lib::services::schema_snapshot::TableRole;
    let users_table = snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == "users")
        .expect("Should find users table");

    assert_eq!(
        users_table.role,
        TableRole::Transactional,
        "users should be detected as Transactional"
    );

    // Verify junction table detection
    let user_roles_table = snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == "user_roles")
        .expect("Should find user_roles table");

    assert_eq!(
        user_roles_table.role,
        TableRole::Junction,
        "user_roles should be detected as Junction"
    );

    // Verify configuration table detection
    let settings_table = snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == "settings")
        .expect("Should find settings table");

    assert_eq!(
        settings_table.role,
        TableRole::Configuration,
        "settings should be detected as Configuration"
    );

    // Verify audit table detection
    let audit_logs_table = snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == "audit_logs")
        .expect("Should find audit_logs table");

    assert_eq!(
        audit_logs_table.role,
        TableRole::Audit,
        "audit_logs should be detected as Audit"
    );

    // Verify naming convention detection
    use local_ts_lib::services::schema_snapshot::CaseStyle;
    assert_eq!(
        snapshot.naming_convention.case_style,
        CaseStyle::SnakeCase,
        "Should detect snake_case naming convention"
    );

    // Verify pattern detection
    use local_ts_lib::services::schema_snapshot::SchemaPattern;
    assert!(
        snapshot.patterns_detected.contains(&SchemaPattern::SoftDeletes),
        "Should detect soft deletes pattern"
    );
    assert!(
        snapshot.patterns_detected.contains(&SchemaPattern::Timestamps),
        "Should detect timestamps pattern"
    );
    assert!(
        snapshot.patterns_detected.contains(&SchemaPattern::UserTracking),
        "Should detect user tracking pattern"
    );
}

#[tokio::test]
#[ignore = "Requires Docker test database"]
async fn test_schema_fingerprinting_and_change_detection() {
    if !test_db_exists() {
        eprintln!("Skipping test: Test database not found");
        return;
    }

    let config = ConnectionConfig::SQLite(SQLiteConfig {
        path: PathBuf::from(TEST_DB_PATH),
        read_only: true,
    });

    let mut provider = SQLiteProvider::new();
    provider
        .connect(config.clone())
        .await
        .expect("Failed to connect");

    let provider_arc = Arc::new(provider);
    let service = IntrospectionService::new(provider_arc.clone());

    // Get initial snapshot and fingerprint
    let snapshot1 = service
        .analyze_schema()
        .await
        .expect("Failed to analyze schema");

    let fingerprint1 = FingerprintService::compute_fingerprint(&snapshot1);

    // Verify fingerprint is not empty
    assert!(!fingerprint1.overall_hash.is_empty(), "Overall hash should not be empty");
    assert_eq!(
        fingerprint1.table_hashes.len(),
        11,
        "Should have 11 table fingerprints"
    );

    // Re-analyze (schema unchanged)
    let snapshot2 = service
        .analyze_schema()
        .await
        .expect("Failed to re-analyze schema");

    let fingerprint2 = FingerprintService::compute_fingerprint(&snapshot2);

    // Fingerprints should be identical for unchanged schema
    assert_eq!(
        fingerprint1.overall_hash, fingerprint2.overall_hash,
        "Fingerprints should match for unchanged schema"
    );

    // Verify table-level fingerprints
    for (table_name, hash1) in &fingerprint1.table_hashes {
        let hash2 = fingerprint2
            .table_hashes
            .get(table_name)
            .expect("Table should exist in both fingerprints");
        assert_eq!(hash1, hash2, "Table fingerprint should match for {}", table_name);
    }
}

#[tokio::test]
#[ignore = "Requires Docker test database"]
async fn test_knowledge_store_behavior() {
    if !test_db_exists() {
        eprintln!("Skipping test: Test database not found");
        return;
    }

    let config = ConnectionConfig::SQLite(SQLiteConfig {
        path: PathBuf::from(TEST_DB_PATH),
        read_only: true,
    });

    let mut provider = SQLiteProvider::new();
    provider
        .connect(config)
        .await
        .expect("Failed to connect");

    let provider_arc = Arc::new(provider);
    let service = IntrospectionService::new(provider_arc.clone());

    let snapshot = service
        .analyze_schema()
        .await
        .expect("Failed to analyze schema");

    let fingerprint = FingerprintService::compute_fingerprint(&snapshot);
    let workspace_manager = setup_workspace_manager();
    let knowledge_store = setup_knowledge_store();

    // Create a test workspace
    let workspace = workspace_manager
        .create_workspace(
            "Integration Test Workspace".to_string(),
            ConnectionConfig::SQLite(SQLiteConfig {
                path: PathBuf::from(TEST_DB_PATH),
                read_only: true,
            }),
        )
        .expect("Failed to create workspace");

    // Create a test explanation
    let explanation = ExplanationData {
        id: uuid::Uuid::new_v4().to_string(),
        entity_type: EntityType::Table,
        entity_id: "users".to_string(),
        explanation: "The users table stores user account information.".to_string(),
        evidence: Some(vec![
            "column:id".to_string(),
            "column:email".to_string(),
            "column:created_at".to_string(),
        ]),
        confidence: Some(0.95),
        fingerprint: fingerprint.overall_hash.clone(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    // Save to knowledge store
    knowledge_store
        .save_explanation(&workspace.id, explanation.clone())
        .expect("Failed to save explanation");

    // Verify retrieval
    let stored = knowledge_store
        .get_explanation(&workspace.id, "users", &fingerprint.overall_hash)
        .expect("Should retrieve from knowledge store")
        .expect("Explanation should exist");

    assert_eq!(
        stored.entity_id, "users",
        "Stored explanation should match"
    );

    // Verify fingerprint mismatch returns None
    let stored_miss = knowledge_store
        .get_explanation(&workspace.id, "users", "different_fingerprint")
        .expect("Should query knowledge store");

    assert!(stored_miss.is_none(), "Should have cache miss with different fingerprint");

    // Count explanations
    let count = knowledge_store
        .count_explanations(&workspace.id, EntityType::Table)
        .expect("Failed to count explanations");

    assert_eq!(count, 1, "Should have 1 table explanation");
}

#[tokio::test]
#[ignore = "Requires Docker test database"]
async fn test_relationship_detection() {
    if !test_db_exists() {
        eprintln!("Skipping test: Test database not found");
        return;
    }

    let config = ConnectionConfig::SQLite(SQLiteConfig {
        path: PathBuf::from(TEST_DB_PATH),
        read_only: true,
    });

    let mut provider = SQLiteProvider::new();
    provider
        .connect(config)
        .await
        .expect("Failed to connect");

    let provider_arc = Arc::new(provider);
    let service = IntrospectionService::new(provider_arc.clone());

    let snapshot = service
        .analyze_schema()
        .await
        .expect("Failed to analyze schema");

    // Verify explicit relationships (from foreign keys)
    assert!(
        snapshot.relationships.len() >= 5,
        "Should have at least 5 explicit relationships"
    );

    // Check for comments -> posts relationship
    let comments_posts_rel = snapshot
        .relationships
        .iter()
        .find(|r| r.from_table == "comments" && r.to_table == "posts");

    assert!(
        comments_posts_rel.is_some(),
        "Should have comments -> posts relationship"
    );

    let rel = comments_posts_rel.unwrap();
    assert_eq!(rel.from_column, "post_id", "Relationship should use post_id");
    assert!(rel.is_explicit, "Relationship should be explicit (FK constraint)");

    // Check for implicit relationships (inferred from naming)
    let posts_users_rel = snapshot
        .relationships
        .iter()
        .find(|r| r.from_table == "posts" && r.to_table == "users" && !r.is_explicit);

    assert!(
        posts_users_rel.is_some(),
        "Should infer posts -> users relationship from user_id column"
    );

    if let Some(rel) = posts_users_rel {
        assert_eq!(rel.from_column, "user_id", "Inferred relationship should use user_id");
        assert!(
            rel.confidence.is_some() && rel.confidence.unwrap() >= 0.7,
            "Inferred relationship should have high confidence"
        );
    }
}

#[tokio::test]
#[ignore = "Requires Docker test database"]
async fn test_end_to_end_workspace_flow() {
    if !test_db_exists() {
        eprintln!("Skipping test: Test database not found");
        return;
    }

    // Create workspace manager and knowledge store
    let workspace_manager = setup_workspace_manager();
    let knowledge_store = setup_knowledge_store();

    // Create a workspace for the test database
    let workspace = workspace_manager
        .create_workspace(
            "E2E Test Workspace".to_string(),
            ConnectionConfig::SQLite(SQLiteConfig {
                path: PathBuf::from(TEST_DB_PATH),
                read_only: true,
            }),
        )
        .expect("Failed to create workspace");

    // Connect and analyze
    let config = ConnectionConfig::SQLite(SQLiteConfig {
        path: PathBuf::from(TEST_DB_PATH),
        read_only: true,
    });

    let mut provider = SQLiteProvider::new();
    provider
        .connect(config)
        .await
        .expect("Failed to connect");

    let provider_arc = Arc::new(provider);
    let service = IntrospectionService::new(provider_arc);

    let snapshot = service
        .analyze_schema()
        .await
        .expect("Failed to analyze schema");

    let fingerprint = FingerprintService::compute_fingerprint(&snapshot);

    // Save schema snapshot to workspace
    workspace_manager
        .save_schema_snapshot(&workspace.id, &snapshot, &fingerprint)
        .expect("Failed to save schema snapshot");

    // Retrieve snapshot
    let retrieved = workspace_manager
        .get_latest_snapshot(&workspace.id)
        .expect("Failed to retrieve snapshot")
        .expect("Snapshot should exist");

    assert_eq!(
        retrieved.0.tables.len(),
        snapshot.tables.len(),
        "Retrieved snapshot should have same table count"
    );

    // Save database summary
    workspace_manager
        .save_database_summary(
            &workspace.id,
            "Test database with 11 tables for integration testing",
        )
        .expect("Failed to save database summary");

    // Clean up
    workspace_manager
        .delete_workspace(&workspace.id)
        .expect("Failed to delete workspace");

    // Verify workspace is deleted
    let workspaces = workspace_manager
        .list_workspaces()
        .expect("Failed to list workspaces");

    assert!(
        workspaces.is_empty(),
        "Workspace list should be empty after deletion"
    );
}
