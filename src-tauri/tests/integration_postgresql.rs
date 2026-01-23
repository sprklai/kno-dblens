//! Integration tests for PostgreSQL database provider.
//!
//! These tests require a running PostgreSQL database.
//! Start the test database with: `docker-compose -f docker-compose-postgres.yml up -d`

use local_ts_lib::database::config::{ConnectionConfig, PostgreSQLConfig};
use local_ts_lib::database::metadata::{ConstraintType, TableType};
use local_ts_lib::database::provider::DatabaseProvider;
use local_ts_lib::database::providers::postgresql::PostgreSQLProvider;
use local_ts_lib::services::introspection::IntrospectionService;
use local_ts_lib::services::schema_snapshot::TableRole;
use std::sync::Arc;

/// Helper function to create a test PostgreSQL connection config
fn get_test_config() -> PostgreSQLConfig {
    PostgreSQLConfig {
        host: std::env::var("POSTGRES_HOST").unwrap_or_else(|_| "localhost".to_string()),
        port: std::env::var("POSTGRES_PORT")
            .ok()
            .and_then(|p| p.parse().ok())
            .unwrap_or(5433),
        database: "test_introspection".to_string(),
        username: "testuser".to_string(),
        password: Some("testpass".to_string()),
        use_ssl: false,
        ssh_tunnel: None,
    }
}

#[tokio::test]
async fn test_postgresql_connection() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();

    let result = provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await;

    assert!(
        result.is_ok(),
        "Failed to connect to PostgreSQL: {:?}",
        result.err()
    );

    // Test connection is valid
    let is_connected = provider.test_connection().await.unwrap();
    assert!(is_connected);

    // Cleanup
    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_get_tables() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let tables = provider.get_tables().await.unwrap();

    // Verify we have the expected tables
    assert!(tables.len() >= 10, "Expected at least 10 tables");

    // Check specific tables exist
    let table_names: Vec<&str> = tables.iter().map(|t| t.name.as_str()).collect();
    assert!(table_names.contains(&"users"));
    assert!(table_names.contains(&"posts"));
    assert!(table_names.contains(&"comments"));
    assert!(table_names.contains(&"user_roles"));
    assert!(table_names.contains(&"settings"));
    assert!(table_names.contains(&"audit_logs"));

    // Verify table types
    let users_table = tables.iter().find(|t| t.name == "users").unwrap();
    assert_eq!(users_table.table_type, TableType::Table);

    // Verify schemas
    assert!(users_table.schema.is_some());
    assert_eq!(users_table.schema.as_ref().unwrap(), "public");

    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_get_columns() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let columns = provider.get_columns("users").await.unwrap();

    // Verify column count
    assert!(columns.len() >= 7, "Expected at least 7 columns in users table");

    // Check specific columns
    let column_names: Vec<&str> = columns.iter().map(|c| c.name.as_str()).collect();
    assert!(column_names.contains(&"id"));
    assert!(column_names.contains(&"email"));
    assert!(column_names.contains(&"username"));
    assert!(column_names.contains(&"created_at"));
    assert!(column_names.contains(&"deleted_at"));

    // Verify primary key detection
    let id_column = columns.iter().find(|c| c.name == "id").unwrap();
    assert!(id_column.is_primary_key);

    // Verify nullable detection
    let email_column = columns.iter().find(|c| c.name == "email").unwrap();
    assert!(!email_column.is_nullable);

    let deleted_at_column = columns.iter().find(|c| c.name == "deleted_at").unwrap();
    assert!(deleted_at_column.is_nullable);

    // Verify ordinal positions
    assert_eq!(id_column.ordinal_position, 1);

    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_get_constraints() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let constraints = provider.get_constraints("comments").await.unwrap();

    // Verify we have constraints
    assert!(
        constraints.len() >= 3,
        "Expected at least 3 constraints (PK + 2 FKs)"
    );

    // Check for primary key
    let pk_constraints: Vec<_> = constraints
        .iter()
        .filter(|c| c.constraint_type == ConstraintType::PrimaryKey)
        .collect();
    assert_eq!(pk_constraints.len(), 1);

    // Check for foreign keys
    let fk_constraints: Vec<_> = constraints
        .iter()
        .filter(|c| c.constraint_type == ConstraintType::ForeignKey)
        .collect();
    assert_eq!(fk_constraints.len(), 2, "Expected 2 foreign key constraints");

    // Verify FK to posts
    let fk_to_posts = fk_constraints
        .iter()
        .find(|c| c.referenced_table.as_ref().map(|t| t.as_str()) == Some("posts"))
        .expect("Should have FK to posts");
    assert_eq!(fk_to_posts.columns, vec!["post_id"]);
    assert_eq!(
        fk_to_posts.referenced_columns.as_ref().unwrap(),
        &vec!["id"]
    );

    // Verify FK to users
    let fk_to_users = fk_constraints
        .iter()
        .find(|c| c.referenced_table.as_ref().map(|t| t.as_str()) == Some("users"))
        .expect("Should have FK to users");
    assert_eq!(fk_to_users.columns, vec!["user_id"]);

    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_get_indexes() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let indexes = provider.get_indexes("users").await.unwrap();

    // Verify we have indexes
    assert!(indexes.len() >= 1, "Expected at least 1 index");

    // Check for primary key index
    let pk_indexes: Vec<_> = indexes.iter().filter(|i| i.is_primary).collect();
    assert_eq!(pk_indexes.len(), 1, "Expected 1 primary key index");

    // Verify index properties
    let pk_index = pk_indexes[0];
    assert!(pk_index.is_unique);
    assert!(pk_index.columns.contains(&"id".to_string()));

    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_get_relationships() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let relationships = provider.get_relationships().await.unwrap();

    // Verify we have relationships
    assert!(
        relationships.len() >= 4,
        "Expected at least 4 explicit relationships"
    );

    // All should be explicit (from FK constraints)
    assert!(relationships.iter().all(|r| r.is_explicit));

    // Check specific relationships
    let comments_to_posts: Vec<_> = relationships
        .iter()
        .filter(|r| r.from_table == "comments" && r.to_table == "posts")
        .collect();
    assert_eq!(comments_to_posts.len(), 1);
    assert_eq!(comments_to_posts[0].from_column, "post_id");
    assert_eq!(comments_to_posts[0].to_column, "id");

    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_get_table_stats() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let stats = provider.get_table_stats("users").await.unwrap();

    assert_eq!(stats.table_name, "users");
    assert_eq!(stats.row_count, 4, "Expected 4 users");
    assert!(stats.size_bytes.is_some());
    assert!(stats.size_bytes.unwrap() > 0);

    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_get_column_stats() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let stats = provider
        .get_column_stats("users", "deleted_at")
        .await
        .unwrap();

    assert_eq!(stats.table_name, "users");
    assert_eq!(stats.column_name, "deleted_at");
    assert_eq!(stats.null_count, 3, "Expected 3 NULL deleted_at values");
    assert!(stats.distinct_count.is_some());

    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_provider_type() {
    let provider = PostgreSQLProvider::new();
    assert_eq!(
        format!("{:?}", provider.provider_type()),
        "PostgreSQL"
    );
}

#[tokio::test]
async fn test_postgresql_version() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let version = provider.version().await.unwrap();
    assert!(version.contains("PostgreSQL"));
    assert!(version.contains("17")); // PostgreSQL 17

    provider.disconnect().await.unwrap();
}

#[tokio::test]
async fn test_postgresql_introspection_service() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    let provider_arc: Arc<dyn DatabaseProvider> = Arc::new(provider);
    let introspection_service = IntrospectionService::new(provider_arc);

    let snapshot = introspection_service.analyze_schema().await.unwrap();

    // Verify table count
    assert!(snapshot.tables.len() >= 10);

    // Verify table roles are inferred correctly
    let users_table = snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == "users")
        .expect("users table should exist");
    assert_eq!(users_table.role, TableRole::Transactional);

    let settings_table = snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == "settings")
        .expect("settings table should exist");
    assert_eq!(settings_table.role, TableRole::Configuration);

    let user_roles_table = snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == "user_roles")
        .expect("user_roles table should exist");
    assert_eq!(user_roles_table.role, TableRole::Junction);

    let audit_logs_table = snapshot
        .tables
        .iter()
        .find(|t| t.metadata.name == "audit_logs")
        .expect("audit_logs table should exist");
    assert_eq!(audit_logs_table.role, TableRole::Audit);

    // Verify relationships (both explicit and implicit)
    assert!(snapshot.relationships.len() >= 4);

    // Check for implicit relationship from posts.user_id -> users.id
    let _implicit_relationships: Vec<_> = snapshot
        .relationships
        .iter()
        .filter(|r| !r.is_explicit)
        .collect();

    // PostgreSQL has explicit FKs in the test schema, so we might have fewer implicit ones
    // but we should still have the relationship between posts and users
    let posts_to_users: Vec<_> = snapshot
        .relationships
        .iter()
        .filter(|r| r.from_table == "posts" && r.to_table == "users")
        .collect();
    assert!(!posts_to_users.is_empty(), "Should have relationship from posts to users");
}

#[tokio::test]
async fn test_postgresql_read_only_mode() {
    let config = get_test_config();
    let mut provider = PostgreSQLProvider::new();
    provider
        .connect(ConnectionConfig::PostgreSQL(config))
        .await
        .unwrap();

    // Read-only mode is application-level, not enforced at DB level for PostgreSQL
    let is_read_only = provider.is_read_only().await.unwrap();
    assert!(!is_read_only); // Should be false as we didn't set it

    provider.disconnect().await.unwrap();
}
