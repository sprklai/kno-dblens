//! Multi-workspace integration tests.
//!
//! These tests verify:
//! - Creating multiple workspaces
//! - Switching between workspaces
//! - Workspace isolation (snapshots, explanations, annotations)
//! - Deleting workspace and cascade cleanup

use std::path::PathBuf;

use local_ts_lib::database::config::{ConnectionConfig, SQLiteConfig};
use local_ts_lib::services::knowledge_store::{
    AnnotationData, EntityType, ExplanationData, KnowledgeStore,
};
use local_ts_lib::services::schema_snapshot::SchemaSnapshot;
use local_ts_lib::services::schema_fingerprint::{FingerprintService, SchemaFingerprint};
use local_ts_lib::services::workspace::{Workspace, WorkspaceManager};
use uuid::Uuid;

/// Create a test in-memory database pool with migrations
fn setup_test_pool() -> local_ts_lib::database::DbPool {
    use diesel::r2d2::{self, ConnectionManager, PooledConnection};
    use diesel::sqlite::SqliteConnection;
    use diesel_migrations::MigrationHarness;
    use std::time::Duration;
    use std::sync::atomic::{AtomicUsize, Ordering};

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
    let mut conn: PooledConnection<ConnectionManager<SqliteConnection>> = pool
        .get()
        .expect("Failed to get connection");
    conn.run_pending_migrations(local_ts_lib::database::MIGRATIONS)
        .expect("Failed to run migrations");
    drop(conn); // Explicitly release the connection

    pool
}

/// Create a test workspace configuration
fn create_test_config(path: &str) -> ConnectionConfig {
    ConnectionConfig::SQLite(SQLiteConfig {
        path: PathBuf::from(path),
        read_only: true,
    })
}

#[test]
fn test_create_multiple_workspaces() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool);

    // Create first workspace
    let workspace1 = manager
        .create_workspace(
            "Production Database".to_string(),
            create_test_config("/data/prod.db"),
        )
        .expect("Failed to create first workspace");

    assert_eq!(workspace1.name, "Production Database");
    assert_eq!(workspace1.database_type.to_string().to_lowercase(), "sqlite");

    // Create second workspace
    let workspace2 = manager
        .create_workspace(
            "Staging Database".to_string(),
            create_test_config("/data/staging.db"),
        )
        .expect("Failed to create second workspace");

    assert_eq!(workspace2.name, "Staging Database");

    // Create third workspace
    let workspace3 = manager
        .create_workspace(
            "Development Database".to_string(),
            create_test_config("/data/dev.db"),
        )
        .expect("Failed to create third workspace");

    // List all workspaces
    let workspaces = manager
        .list_workspaces()
        .expect("Failed to list workspaces");

    assert_eq!(workspaces.len(), 3, "Should have 3 workspaces");

    // Verify workspaces are ordered by last_accessed (most recent first)
    assert_eq!(
        workspaces[0].id, workspace3.id,
        "Most recent workspace should be first"
    );
    assert_eq!(
        workspaces[1].id, workspace2.id,
        "Middle workspace should be second"
    );
    assert_eq!(
        workspaces[2].id, workspace1.id,
        "Oldest workspace should be last"
    );
}

#[test]
fn test_switch_between_workspaces() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool);

    // Create two workspaces
    let workspace1 = manager
        .create_workspace("Workspace 1".to_string(), create_test_config("/db1.db"))
        .expect("Failed to create workspace 1");

    let workspace2 = manager
        .create_workspace("Workspace 2".to_string(), create_test_config("/db2.db"))
        .expect("Failed to create workspace 2");

    // Get workspace 1
    let retrieved1 = manager
        .get_workspace(&workspace1.id)
        .expect("Failed to get workspace 1");

    assert_eq!(retrieved1.id, workspace1.id);
    assert_eq!(retrieved1.name, "Workspace 1");

    // Update last accessed for workspace 1
    manager
        .update_last_accessed(&workspace1.id)
        .expect("Failed to update last accessed");

    // List workspaces - workspace 1 should now be first
    let workspaces = manager
        .list_workspaces()
        .expect("Failed to list workspaces");

    assert_eq!(
        workspaces[0].id, workspace1.id,
        "Workspace 1 should be first after updating last_accessed"
    );

    // Switch to workspace 2
    let retrieved2 = manager
        .get_workspace(&workspace2.id)
        .expect("Failed to get workspace 2");

    assert_eq!(retrieved2.id, workspace2.id);
    assert_eq!(retrieved2.name, "Workspace 2");

    // Update last accessed for workspace 2
    manager
        .update_last_accessed(&workspace2.id)
        .expect("Failed to update last accessed");

    // List workspaces - workspace 2 should now be first
    let workspaces = manager
        .list_workspaces()
        .expect("Failed to list workspaces");

    assert_eq!(
        workspaces[0].id, workspace2.id,
        "Workspace 2 should be first after updating last_accessed"
    );
}

#[test]
fn test_workspace_schema_snapshots_isolation() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool);

    // Create two workspaces
    let workspace1 = manager
        .create_workspace("Workspace 1".to_string(), create_test_config("/db1.db"))
        .expect("Failed to create workspace 1");

    let workspace2 = manager
        .create_workspace("Workspace 2".to_string(), create_test_config("/db2.db"))
        .expect("Failed to create workspace 2");

    // Create different schema snapshots for each workspace
    let snapshot1 = SchemaSnapshot {
        database_type: local_ts_lib::database::metadata::DatabaseType::SQLite,
        tables: vec![],
        relationships: vec![],
        naming_convention: local_ts_lib::services::schema_snapshot::NamingConvention {
            case_style: local_ts_lib::services::schema_snapshot::CaseStyle::SnakeCase,
            table_plurality: local_ts_lib::services::schema_snapshot::TablePlurality::Plural,
            timestamp_pattern: local_ts_lib::services::schema_snapshot::TimestampPattern::SuffixAt,
        },
        patterns_detected: vec![],
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    let snapshot2 = SchemaSnapshot {
        database_type: local_ts_lib::database::metadata::DatabaseType::PostgreSQL, // Different type
        tables: vec![],
        relationships: vec![],
        naming_convention: local_ts_lib::services::schema_snapshot::NamingConvention {
            case_style: local_ts_lib::services::schema_snapshot::CaseStyle::CamelCase,
            table_plurality: local_ts_lib::services::schema_snapshot::TablePlurality::Singular,
            timestamp_pattern: local_ts_lib::services::schema_snapshot::TimestampPattern::SuffixDate,
        },
        patterns_detected: vec![],
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    let fingerprint1 = SchemaFingerprint {
        overall_hash: "hash1".to_string(),
        table_hashes: std::collections::HashMap::new(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    let fingerprint2 = SchemaFingerprint {
        overall_hash: "hash2".to_string(),
        table_hashes: std::collections::HashMap::new(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    // Save snapshots to respective workspaces
    manager
        .save_schema_snapshot(&workspace1.id, &snapshot1, &fingerprint1)
        .expect("Failed to save snapshot 1");

    manager
        .save_schema_snapshot(&workspace2.id, &snapshot2, &fingerprint2)
        .expect("Failed to save snapshot 2");

    // Verify isolation - each workspace should have its own snapshot
    let retrieved1 = manager
        .get_latest_snapshot(&workspace1.id)
        .expect("Failed to get snapshot 1")
        .expect("Snapshot 1 should exist");

    // Verify the database type is different (not comparing fingerprint as it gets recomputed)
    assert_eq!(
        format!("{:?}", retrieved1.0.database_type),
        "SQLite",
        "Workspace 1 should have SQLite type"
    );

    let retrieved2 = manager
        .get_latest_snapshot(&workspace2.id)
        .expect("Failed to get snapshot 2")
        .expect("Snapshot 2 should exist");

    assert_eq!(
        format!("{:?}", retrieved2.0.database_type),
        "PostgreSQL",
        "Workspace 2 should have PostgreSQL type"
    );
}

#[test]
fn test_workspace_explanations_isolation() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool.clone());
    let knowledge_store = KnowledgeStore::new(pool);

    // Create two workspaces
    let workspace1 = manager
        .create_workspace("Workspace 1".to_string(), create_test_config("/db1.db"))
        .expect("Failed to create workspace 1")
        .id;

    let workspace2 = manager
        .create_workspace("Workspace 2".to_string(), create_test_config("/db2.db"))
        .expect("Failed to create workspace 2")
        .id;

    // Add explanations to workspace 1
    let explanation1a = ExplanationData {
        id: Uuid::new_v4().to_string(),
        entity_type: EntityType::Table,
        entity_id: "users".to_string(),
        explanation: "Users table in workspace 1".to_string(),
        evidence: None,
        confidence: Some(0.9),
        fingerprint: "fp1".to_string(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    let explanation1b = ExplanationData {
        id: Uuid::new_v4().to_string(),
        entity_type: EntityType::Table,
        entity_id: "posts".to_string(),
        explanation: "Posts table in workspace 1".to_string(),
        evidence: None,
        confidence: Some(0.85),
        fingerprint: "fp1".to_string(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    knowledge_store
        .save_explanation(&workspace1, explanation1a)
        .expect("Failed to save explanation 1a");

    knowledge_store
        .save_explanation(&workspace1, explanation1b)
        .expect("Failed to save explanation 1b");

    // Add explanations to workspace 2
    let explanation2 = ExplanationData {
        id: Uuid::new_v4().to_string(),
        entity_type: EntityType::Table,
        entity_id: "users".to_string(),
        explanation: "Users table in workspace 2".to_string(),
        evidence: None,
        confidence: Some(0.95),
        fingerprint: "fp2".to_string(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    knowledge_store
        .save_explanation(&workspace2, explanation2)
        .expect("Failed to save explanation 2");

    // Verify workspace 1 has 2 explanations
    let count1 = knowledge_store
        .count_explanations(&workspace1, EntityType::Table)
        .expect("Failed to count workspace 1 explanations");

    assert_eq!(count1, 2, "Workspace 1 should have 2 table explanations");

    // Verify workspace 2 has 1 explanation
    let count2 = knowledge_store
        .count_explanations(&workspace2, EntityType::Table)
        .expect("Failed to count workspace 2 explanations");

    assert_eq!(count2, 1, "Workspace 2 should have 1 table explanation");

    // Verify explanations are different
    let retrieved1 = knowledge_store
        .get_explanation(&workspace1, "users", "fp1")
        .expect("Failed to get explanation 1")
        .expect("Explanation 1 should exist");

    assert_eq!(
        retrieved1.explanation, "Users table in workspace 1",
        "Workspace 1 explanation should match"
    );

    let retrieved2 = knowledge_store
        .get_explanation(&workspace2, "users", "fp2")
        .expect("Failed to get explanation 2")
        .expect("Explanation 2 should exist");

    assert_eq!(
        retrieved2.explanation, "Users table in workspace 2",
        "Workspace 2 explanation should match"
    );

    // Verify cross-workspace access returns None (isolation)
    let cross_access = knowledge_store
        .get_explanation(&workspace1, "users", "fp2")
        .expect("Failed to query cross-workspace");

    assert!(
        cross_access.is_none(),
        "Should not find workspace 2 explanation in workspace 1"
    );
}

#[test]
fn test_workspace_annotations_isolation() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool.clone());
    let knowledge_store = KnowledgeStore::new(pool);

    // Create two workspaces
    let workspace1 = manager
        .create_workspace("Workspace 1".to_string(), create_test_config("/db1.db"))
        .expect("Failed to create workspace 1")
        .id;

    let workspace2 = manager
        .create_workspace("Workspace 2".to_string(), create_test_config("/db2.db"))
        .expect("Failed to create workspace 2")
        .id;

    // Add annotations to workspace 1
    let annotation1 = knowledge_store
        .save_annotation(
            &workspace1,
            "users",
            "User accounts table - primary entity".to_string(),
        )
        .expect("Failed to save annotation 1");

    let annotation2 = knowledge_store
        .save_annotation(&workspace1, "users", "Contains email and password".to_string())
        .expect("Failed to save annotation 2");

    // Add annotations to workspace 2
    let annotation3 = knowledge_store
        .save_annotation(&workspace2, "users", "Different users table".to_string())
        .expect("Failed to save annotation 3");

    // Verify workspace 1 has 2 annotations
    let annotations1 = knowledge_store
        .get_annotations(&workspace1, "users")
        .expect("Failed to get annotations 1");

    assert_eq!(annotations1.len(), 2, "Workspace 1 should have 2 annotations");

    // Verify workspace 2 has 1 annotation
    let annotations2 = knowledge_store
        .get_annotations(&workspace2, "users")
        .expect("Failed to get annotations 2");

    assert_eq!(annotations2.len(), 1, "Workspace 2 should have 1 annotation");

    // Verify content is isolated
    assert!(
        annotations1.iter().any(|a| a.id == annotation1.id),
        "Workspace 1 should contain annotation1"
    );
    assert!(
        annotations1.iter().any(|a| a.id == annotation2.id),
        "Workspace 1 should contain annotation2"
    );
    assert!(
        annotations2.iter().any(|a| a.id == annotation3.id),
        "Workspace 2 should contain annotation3"
    );
    assert!(
        !annotations2.iter().any(|a| a.id == annotation1.id),
        "Workspace 2 should NOT contain annotation1"
    );
}

#[test]
fn test_workspace_rename() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool);

    // Create a workspace
    let workspace = manager
        .create_workspace(
            "Original Name".to_string(),
            create_test_config("/test.db"),
        )
        .expect("Failed to create workspace");

    // Rename the workspace
    let renamed = manager
        .rename_workspace(&workspace.id, "Updated Name".to_string())
        .expect("Failed to rename workspace");

    assert_eq!(renamed.id, workspace.id, "ID should remain the same");
    assert_eq!(renamed.name, "Updated Name", "Name should be updated");

    // Verify the rename persisted
    let retrieved = manager
        .get_workspace(&workspace.id)
        .expect("Failed to retrieve workspace");

    assert_eq!(retrieved.name, "Updated Name", "Name should persist after rename");
}

#[test]
fn test_delete_workspace_cascade_cleanup() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool.clone());
    let knowledge_store = KnowledgeStore::new(pool);

    // Create two workspaces
    let workspace1 = manager
        .create_workspace("Workspace 1".to_string(), create_test_config("/db1.db"))
        .expect("Failed to create workspace 1")
        .id;

    let workspace2 = manager
        .create_workspace("Workspace 2".to_string(), create_test_config("/db2.db"))
        .expect("Failed to create workspace 2")
        .id;

    // Add data to workspace 1
    let snapshot = SchemaSnapshot {
        database_type: local_ts_lib::database::metadata::DatabaseType::SQLite,
        tables: vec![],
        relationships: vec![],
        naming_convention: local_ts_lib::services::schema_snapshot::NamingConvention {
            case_style: local_ts_lib::services::schema_snapshot::CaseStyle::SnakeCase,
            table_plurality: local_ts_lib::services::schema_snapshot::TablePlurality::Plural,
            timestamp_pattern: local_ts_lib::services::schema_snapshot::TimestampPattern::SuffixAt,
        },
        patterns_detected: vec![],
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    let fingerprint = SchemaFingerprint {
        overall_hash: "test_hash".to_string(),
        table_hashes: std::collections::HashMap::new(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    manager
        .save_schema_snapshot(&workspace1, &snapshot, &fingerprint)
        .expect("Failed to save snapshot");

    let explanation = ExplanationData {
        id: Uuid::new_v4().to_string(),
        entity_type: EntityType::Table,
        entity_id: "users".to_string(),
        explanation: "Test explanation".to_string(),
        evidence: None,
        confidence: Some(0.9),
        fingerprint: "test_hash".to_string(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    knowledge_store
        .save_explanation(&workspace1, explanation)
        .expect("Failed to save explanation");

    let annotation = knowledge_store
        .save_annotation(&workspace1, "users", "Test annotation".to_string())
        .expect("Failed to save annotation");

    // Verify data exists before deletion
    let snapshot_before = manager
        .get_latest_snapshot(&workspace1)
        .expect("Failed to get snapshot before delete");
    assert!(snapshot_before.is_some(), "Snapshot should exist before delete");

    let explanation_before = knowledge_store
        .get_explanation(&workspace1, "users", "test_hash")
        .expect("Failed to get explanation before delete");
    assert!(explanation_before.is_some(), "Explanation should exist before delete");

    let annotations_before = knowledge_store
        .get_annotations(&workspace1, "users")
        .expect("Failed to get annotations before delete");
    assert_eq!(annotations_before.len(), 1, "Annotation should exist before delete");

    // Delete workspace 1
    manager
        .delete_workspace(&workspace1)
        .expect("Failed to delete workspace 1");

    // Verify workspace 1 is deleted
    let workspaces = manager
        .list_workspaces()
        .expect("Failed to list workspaces");

    assert_eq!(workspaces.len(), 1, "Should have 1 workspace remaining");
    assert_eq!(
        workspaces[0].id, workspace2,
        "Remaining workspace should be workspace 2"
    );

    // Verify cascade deletion - snapshot should be gone
    let snapshot_after = manager
        .get_latest_snapshot(&workspace1)
        .expect("Failed to query snapshot after delete");
    assert!(snapshot_after.is_none(), "Snapshot should be deleted with workspace");

    // Verify cascade deletion - explanations should be gone
    let explanation_after = knowledge_store
        .get_explanation(&workspace1, "users", "test_hash")
        .expect("Failed to query explanation after delete");
    assert!(explanation_after.is_none(), "Explanation should be deleted with workspace");

    // Verify cascade deletion - annotations should be gone
    let annotations_after = knowledge_store
        .get_annotations(&workspace1, "users")
        .expect("Failed to query annotations after delete");
    assert_eq!(annotations_after.len(), 0, "Annotations should be deleted with workspace");

    // Verify workspace 2 is unaffected
    let workspace2_retrieved = manager
        .get_workspace(&workspace2)
        .expect("Workspace 2 should still exist");
    assert_eq!(workspace2_retrieved.name, "Workspace 2");
}

#[test]
fn test_workspace_database_summary() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool);

    // Create workspace
    let workspace = manager
        .create_workspace("Test Workspace".to_string(), create_test_config("/test.db"))
        .expect("Failed to create workspace")
        .id;

    // Initially, no summary
    let summary_before = manager
        .get_database_summary(&workspace)
        .expect("Failed to get summary before");

    assert!(summary_before.is_none(), "Summary should be None initially");

    // Save a summary
    manager
        .save_database_summary(
            &workspace,
            "Test database with 5 tables for unit testing",
        )
        .expect("Failed to save summary");

    // Retrieve summary
    let summary_after = manager
        .get_database_summary(&workspace)
        .expect("Failed to get summary after")
        .expect("Summary should exist after save");

    assert_eq!(
        summary_after,
        "Test database with 5 tables for unit testing"
    );

    // Update summary
    manager
        .save_database_summary(&workspace, "Updated summary text")
        .expect("Failed to update summary");

    let summary_updated = manager
        .get_database_summary(&workspace)
        .expect("Failed to get updated summary")
        .expect("Summary should exist after update");

    assert_eq!(summary_updated, "Updated summary text");
}

#[test]
fn test_workspace_count_and_ordering() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool);

    // Create workspaces with a delay to ensure different timestamps
    let workspace1 = manager
        .create_workspace("Workspace 1".to_string(), create_test_config("/db1.db"))
        .expect("Failed to create workspace 1");

    // Small delay to ensure timestamp difference
    std::thread::sleep(std::time::Duration::from_millis(10));

    let workspace2 = manager
        .create_workspace("Workspace 2".to_string(), create_test_config("/db2.db"))
        .expect("Failed to create workspace 2");

    std::thread::sleep(std::time::Duration::from_millis(10));

    let workspace3 = manager
        .create_workspace("Workspace 3".to_string(), create_test_config("/db3.db"))
        .expect("Failed to create workspace 3");

    // List workspaces
    let workspaces = manager
        .list_workspaces()
        .expect("Failed to list workspaces");

    assert_eq!(workspaces.len(), 3);

    // Should be ordered by last_accessed DESC (most recent first)
    assert_eq!(workspaces[0].id, workspace3.id);
    assert_eq!(workspaces[1].id, workspace2.id);
    assert_eq!(workspaces[2].id, workspace1.id);

    // Update workspace 1's last accessed time
    manager
        .update_last_accessed(&workspace1.id)
        .expect("Failed to update last accessed");

    // List again - workspace 1 should now be first
    let workspaces = manager
        .list_workspaces()
        .expect("Failed to list workspaces after update");

    assert_eq!(workspaces[0].id, workspace1.id, "Workspace 1 should be first after update");
}

#[test]
fn test_clear_cache_per_workspace() {
    let pool = setup_test_pool();
    let manager = WorkspaceManager::new(pool.clone());
    let knowledge_store = KnowledgeStore::new(pool);

    // Create two workspaces
    let workspace1 = manager
        .create_workspace("Workspace 1".to_string(), create_test_config("/db1.db"))
        .expect("Failed to create workspace 1")
        .id;

    let workspace2 = manager
        .create_workspace("Workspace 2".to_string(), create_test_config("/db2.db"))
        .expect("Failed to create workspace 2")
        .id;

    // Add explanations to both workspaces
    let explanation1 = ExplanationData {
        id: Uuid::new_v4().to_string(),
        entity_type: EntityType::Table,
        entity_id: "users".to_string(),
        explanation: "Users in workspace 1".to_string(),
        evidence: None,
        confidence: Some(0.9),
        fingerprint: "fp1".to_string(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    let explanation2 = ExplanationData {
        id: Uuid::new_v4().to_string(),
        entity_type: EntityType::Table,
        entity_id: "posts".to_string(),
        explanation: "Posts in workspace 2".to_string(),
        evidence: None,
        confidence: Some(0.85),
        fingerprint: "fp2".to_string(),
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    knowledge_store
        .save_explanation(&workspace1, explanation1)
        .expect("Failed to save explanation 1");

    knowledge_store
        .save_explanation(&workspace2, explanation2)
        .expect("Failed to save explanation 2");

    // Clear cache for workspace 1
    let cleared = knowledge_store
        .clear_workspace_cache(&workspace1)
        .expect("Failed to clear cache for workspace 1");

    assert_eq!(cleared, 1, "Should clear 1 explanation from workspace 1");

    // Verify workspace 1 cache is cleared
    let count1 = knowledge_store
        .count_explanations(&workspace1, EntityType::Table)
        .expect("Failed to count workspace 1 explanations");

    assert_eq!(count1, 0, "Workspace 1 should have 0 explanations after clear");

    // Verify workspace 2 cache is unaffected
    let count2 = knowledge_store
        .count_explanations(&workspace2, EntityType::Table)
        .expect("Failed to count workspace 2 explanations");

    assert_eq!(count2, 1, "Workspace 2 should still have 1 explanation");
}
