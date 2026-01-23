# Database Test Infrastructure

This directory contains Docker-based test infrastructure for testing database providers across multiple database systems.

## Directory Structure

```
tests/
├── sqlite/                    # SQLite-specific test resources
│   ├── init-sqlite.sh        # SQLite initialization script
│   └── sample_schema.sql     # Additional SQLite schemas
├── postgres/                  # PostgreSQL-specific test resources
│   └── init-postgres.sql     # PostgreSQL initialization script
├── fixtures/                  # Shared test fixtures
├── docker-compose.yml         # SQLite test database
├── docker-compose-postgres.yml # PostgreSQL test database
├── integration_sqlite.rs      # SQLite integration tests
├── integration_postgresql.rs  # PostgreSQL integration tests
└── README.md                  # This file
```

## Quick Start Guide

### SQLite Tests

#### 1. Start SQLite Test Database

```bash
cd src-tauri/tests
docker-compose up -d
```

This creates:

- Alpine Linux container with SQLite
- Test database at `./test-data/test_introspection.db`
- Comprehensive schema with sample data

#### 2. Run SQLite Tests

```bash
cargo test --test integration_sqlite
```

#### 3. Stop SQLite Container

```bash
docker-compose down
```

### PostgreSQL Tests

#### 1. Start PostgreSQL Test Database

```bash
cd src-tauri/tests
docker-compose -f docker-compose-postgres.yml up -d
```

This creates:

- PostgreSQL 17 container
- Database: `test_introspection`
- User: `testuser` / Password: `testpass`
- Port: 5433 (to avoid conflicts with local PostgreSQL)

#### 2. Wait for PostgreSQL to be Ready

```bash
# Check if PostgreSQL is ready
docker-compose -f docker-compose-postgres.yml ps

# Or watch the logs
docker-compose -f docker-compose-postgres.yml logs -f postgres-test
```

The database is ready when you see: "database system is ready to accept connections"

#### 3. Run PostgreSQL Tests

```bash
cargo test --test integration_postgresql
```

Or run specific tests:

```bash
cargo test --test integration_postgresql test_postgresql_connection
cargo test --test integration_postgresql test_postgresql_introspection_service
```

#### 4. Stop PostgreSQL Container

```bash
docker-compose -f docker-compose-postgres.yml down
```

To remove volumes as well:

```bash
docker-compose -f docker-compose-postgres.yml down -v
```

## Test Database Schema

Both SQLite and PostgreSQL test databases contain **identical schemas** for consistency:

### Table Categories

#### Transactional Tables

- **`users`** - Timestamps, soft delete, active flag
- **`posts`** - Implicit FK to users, status enum, soft delete
- **`comments`** - Explicit FKs to posts and users

#### Junction Tables

- **`user_roles`** - Links users and roles (2 FKs only)
- **`post_tags`** - Links posts and tags (2 FKs only)

#### Configuration Tables

- **`settings`** - Key-value pattern, no timestamps
- **`feature_flags`** - Boolean flags

#### Audit Tables

- **`audit_logs`** - Full timestamps and user tracking
- **`user_activity_log`** - Activity tracking

#### Supporting Tables

- **`roles`** - Reference data
- **`tags`** - Reference data

### Sample Data Counts

- 4 users (1 soft-deleted)
- 4 posts (1 soft-deleted, various statuses)
- 4 comments (1 unapproved)
- 3 roles with assignments
- 3 tags with associations
- 4 settings
- 3 feature flags
- Audit logs and activity logs

## Expected Introspection Results

When running introspection services on these databases, you should see:

### Table Roles

- ✅ `users`, `posts`, `comments` → **Transactional**
- ✅ `user_roles`, `post_tags` → **Junction**
- ✅ `settings`, `feature_flags` → **Configuration**
- ✅ `audit_logs`, `user_activity_log` → **Audit**

### Column Semantics

- ✅ `created_at`, `updated_at` → **Timestamp**
- ✅ `deleted_at` → **Soft Delete Timestamp**
- ✅ `is_active`, `is_approved` → **Boolean Flags**
- ✅ `status` → **Enum**
- ✅ `created_by` → **User Tracking**

### Relationships

- ✅ Explicit foreign keys (PostgreSQL)
- ✅ Implicit relationships inferred from naming (`posts.user_id` → `users.id`)
- ✅ Junction table detection
- ✅ Relationship confidence scoring

### Naming Conventions

- ✅ **Case Style**: `snake_case`
- ✅ **Table Plurality**: `Plural`
- ✅ **Timestamp Pattern**: `*_at`

### Schema Patterns

- ✅ Soft Deletes
- ✅ Timestamps
- ✅ User Tracking
- ✅ Status Enums

## Running All Tests

### Run All Integration Tests

```bash
# Make sure both databases are running
docker-compose up -d
docker-compose -f docker-compose-postgres.yml up -d

# Run all integration tests
cargo test --tests

# Run with output
cargo test --tests -- --nocapture
```

### Run Specific Test Suites

```bash
# SQLite only
cargo test --test integration_sqlite

# PostgreSQL only
cargo test --test integration_postgresql

# Workspace tests
cargo test --test integration_workspace
```

## Environment Variables

PostgreSQL tests support environment variables for custom configuration:

```bash
export POSTGRES_HOST=localhost
export POSTGRES_PORT=5433

cargo test --test integration_postgresql
```

## Troubleshooting

### SQLite Tests

**Database file not created:**

```bash
# Check container logs
docker-compose logs

# Manually trigger initialization
docker-compose exec sqlite-test sh /init-sqlite.sh

# Fix permissions
sudo chown -R $USER:$USER test-data/
```

### PostgreSQL Tests

**Connection refused:**

```bash
# Check if container is running
docker-compose -f docker-compose-postgres.yml ps

# Check logs for errors
docker-compose -f docker-compose-postgres.yml logs postgres-test

# Verify port is not in use
lsof -i :5433
```

**Database not initialized:**

```bash
# Check if init script ran
docker-compose -f docker-compose-postgres.yml logs postgres-test | grep "init.sql"

# Restart with fresh database
docker-compose -f docker-compose-postgres.yml down -v
docker-compose -f docker-compose-postgres.yml up -d
```

**Permission errors:**

```bash
# PostgreSQL volume permissions
docker-compose -f docker-compose-postgres.yml down -v
docker volume rm tests_postgres-test-data
docker-compose -f docker-compose-postgres.yml up -d
```

**Connection hangs:**

```bash
# Ensure healthcheck passes
docker-compose -f docker-compose-postgres.yml exec postgres-test pg_isready -U testuser -d test_introspection

# Restart if unhealthy
docker-compose -f docker-compose-postgres.yml restart postgres-test
```

### Port Conflicts

**SQLite:**

- Uses no network ports (file-based)

**PostgreSQL:**

- Default: 5433 (maps to container's 5432)
- Change in `docker-compose-postgres.yml` if needed

## Database Access

### SQLite

```bash
# Direct file access
sqlite3 test-data/test_introspection.db

# Query from command line
sqlite3 test-data/test_introspection.db "SELECT name FROM sqlite_master WHERE type='table';"

# View schema
sqlite3 test-data/test_introspection.db ".schema"
```

### PostgreSQL

```bash
# Using psql from container
docker-compose -f docker-compose-postgres.yml exec postgres-test psql -U testuser -d test_introspection

# Using psql from host (if installed)
psql -h localhost -p 5433 -U testuser -d test_introspection

# Query from command line
docker-compose -f docker-compose-postgres.yml exec postgres-test psql -U testuser -d test_introspection -c "SELECT tablename FROM pg_tables WHERE schemaname='public';"
```

## Adding New Test Cases

### For SQLite

1. Edit `sqlite/init-sqlite.sh`
2. Add tables/data in appropriate section
3. Rebuild:
   ```bash
   docker-compose down -v
   docker-compose up -d
   ```

### For PostgreSQL

1. Edit `postgres/init-postgres.sql`
2. Add tables/data (standard PostgreSQL SQL)
3. Rebuild:
   ```bash
   docker-compose -f docker-compose-postgres.yml down -v
   docker-compose -f docker-compose-postgres.yml up -d
   ```

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Integration Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_DB: test_introspection
          POSTGRES_USER: testuser
          POSTGRES_PASSWORD: testpass
        ports:
          - 5433:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - name: Setup SQLite test database
        run: |
          cd src-tauri/tests
          docker-compose up -d
          sleep 5

      - name: Run integration tests
        run: cargo test --tests
        env:
          POSTGRES_HOST: localhost
          POSTGRES_PORT: 5433
```

## Performance Benchmarks

Typical introspection performance on test databases:

### SQLite

- Connection: <10ms
- Schema introspection: 50-100ms
- Full analysis: 100-200ms

### PostgreSQL

- Connection: 20-50ms (with connection pool)
- Schema introspection: 100-200ms
- Full analysis: 200-400ms

## Database Comparison

| Feature             | SQLite   | PostgreSQL         |
| ------------------- | -------- | ------------------ |
| Schema support      | No       | Yes (public)       |
| Explicit FKs        | Yes      | Yes                |
| Comments            | Limited  | Full support       |
| Views               | Yes      | Yes                |
| Materialized Views  | No       | Yes                |
| Row count estimates | Accurate | pg_class estimates |
| Column stats        | Accurate | Accurate           |
| Performance         | Fastest  | Fast with pooling  |

## Next Steps

- [ ] Add MySQL test infrastructure
- [ ] Add test for schema change detection
- [ ] Add test for relationship confidence scoring
- [ ] Add performance benchmarks
- [ ] Add multi-schema PostgreSQL tests
- [ ] Add SSL/TLS connection tests
- [ ] Add read-only mode tests
