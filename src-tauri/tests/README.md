# Docker Test Environment for Schema Introspection

This directory contains Docker-based test infrastructure for the Schema Introspection Engine.

## Quick Start

### 1. Start the Test Database

```bash
cd src-tauri/tests
docker-compose up -d
```

This will:

- Create an Alpine Linux container
- Install SQLite
- Generate a comprehensive test database at `./test-data/test_introspection.db`
- Keep the container running for access

### 2. Access the Test Database

The database file is available at:

```
src-tauri/tests/test-data/test_introspection.db
```

You can connect to it directly from your application or inspect it manually:

```bash
# View database schema
sqlite3 src-tauri/tests/test-data/test_introspection.db ".schema"

# Query tables
sqlite3 src-tauri/tests/test-data/test_introspection.db "SELECT name FROM sqlite_master WHERE type='table';"

# Interactive mode
sqlite3 src-tauri/tests/test-data/test_introspection.db
```

### 3. Stop the Container

```bash
docker-compose down
```

To remove the generated database as well:

```bash
docker-compose down -v
rm -rf test-data
```

## Test Database Schema

The generated database includes:

### Transactional Tables

- **`users`** - Has timestamps (`created_at`, `updated_at`), soft delete (`deleted_at`), and active flag
- **`posts`** - Has implicit FK (`user_id`), status enum, soft delete, timestamps
- **`comments`** - Has explicit FKs to `posts` and `users`, timestamps

### Junction Tables

- **`user_roles`** - Links `users` and `roles` (2 FKs only)
- **`post_tags`** - Links `posts` and `tags` (2 FKs only)

### Configuration Tables

- **`settings`** - Key-value pattern, low row count, no timestamps
- **`feature_flags`** - Boolean flags, low row count

### Audit Tables

- **`audit_logs`** - Has all timestamp fields and user tracking (`created_by`)
- **`user_activity_log`** - Activity tracking with timestamps

### Supporting Tables

- **`roles`** - Simple reference table
- **`tags`** - Simple reference table

## Expected Introspection Results

When running the introspection service on this database, you should see:

### Table Roles

- ✅ `users`, `posts`, `comments` → **Transactional**
- ✅ `user_roles`, `post_tags` → **Junction**
- ✅ `settings`, `feature_flags` → **Configuration**
- ✅ `audit_logs`, `user_activity_log` → **Audit**

### Column Semantics

- ✅ `created_at`, `updated_at` → **Timestamp** columns
- ✅ `deleted_at` → **Soft Delete Timestamp**
- ✅ `is_active`, `is_approved` → **Soft Delete Flag**
- ✅ `status` → **Status Enum**
- ✅ `created_by` → **User Tracking**

### Implicit Relationships

- ✅ `posts.user_id` → `users.id` (inferred, confidence ~0.9)
- ✅ `comments.post_id` → `posts.id` (explicit FK)
- ✅ `comments.user_id` → `users.id` (explicit FK)

### Naming Conventions

- ✅ **Case Style**: `snake_case`
- ✅ **Table Plurality**: `Plural`
- ✅ **Timestamp Pattern**: `*_at`

### Schema Patterns

- ✅ Soft Deletes
- ✅ Timestamps
- ✅ User Tracking

## Sample Data

The database includes realistic sample data:

- 4 users (1 soft-deleted)
- 4 posts (1 soft-deleted, various statuses)
- 4 comments (1 unapproved)
- 3 roles with assignments
- 3 tags with post associations
- 4 settings
- 3 feature flags
- Audit logs and activity logs

## Integration Testing

Use this database for integration tests:

```rust
#[tokio::test]
async fn test_introspection_with_docker_db() {
    let db_path = "tests/test-data/test_introspection.db";

    // Connect via SQLiteProvider
    let config = ConnectionConfig::SQLite(SQLiteConfig {
        path: PathBuf::from(db_path),
        read_only: true,
    });

    let mut provider = SQLiteProvider::new();
    provider.connect(config).await.unwrap();

    // Run introspection
    let service = IntrospectionService::new(Arc::new(provider));
    let snapshot = service.analyze_schema().await.unwrap();

    // Verify results
    assert_eq!(snapshot.naming_convention.case_style, CaseStyle::SnakeCase);
    // ... more assertions
}
```

## Troubleshooting

### Container won't start

```bash
# Check logs
docker-compose logs

# Rebuild
docker-compose down
docker-compose up --build
```

### Database not created

```bash
# Check if script has execute permissions
chmod +x init-sqlite.sh

# Manually run the script
docker-compose exec sqlite-test sh /init-sqlite.sh
```

### Permission issues

```bash
# Fix ownership
sudo chown -R $USER:$USER test-data/
```

## Extending the Test Database

To add more test cases, edit `init-sqlite.sh` and add your tables/data in the appropriate section. Then rebuild:

```bash
docker-compose down -v
docker-compose up -d
```
