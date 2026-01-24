# DBLens Integration Tests

Rust integration tests for database providers and workspace management.

## Directory Structure

```
dockertests/tests/
├── Cargo.toml              # Test crate configuration
├── main.rs                 # Test harness
├── fixtures/               # Shared test fixtures
│   ├── postgres/           # PostgreSQL SQL schemas
│   └── sqlite/             # SQLite database schemas
├── integration_sqlite.rs   # SQLite integration tests
├── integration_postgresql.rs  # PostgreSQL integration tests
├── integration_ssh.rs      # SSH tunnel integration tests
├── integration_workspace.rs   # Workspace integration tests
└── POSTGRES_TESTING.md     # PostgreSQL testing guide
```

## Quick Start

### 1. Start Test Databases

```bash
cd dockertests

# Start all test databases
./compose.sh all up

# Or start specific databases
./compose.sh postgres up
./compose.sh mysql up
./compose.sh sqlite up

# Check status
./compose.sh all status
```

### 2. Run Integration Tests

```bash
# From project root
cargo test --workspace --tests

# Run specific test suites
cargo test -p dblens-integration-tests integration_sqlite
cargo test -p dblens-integration-tests integration_postgresql
cargo test -p dblens-integration-tests integration_ssh -- --ignored
cargo test -p dblens-integration-tests integration_workspace
```

### 3. Stop Test Databases

```bash
cd dockertests
./compose.sh all down

# Or clean with volumes
./compose.sh all clean
```

## Test Databases

For detailed information about test databases and connection parameters, see [the main README](../README.md).

### Connection Details

| Database   | Host      | Port | Database              | User     | Password |
| ---------- | --------- | ---- | --------------------- | -------- | -------- |
| PostgreSQL | localhost | 5433 | test_introspection    | testuser | testpass |
| MySQL      | localhost | 3307 | test_introspection    | testuser | testpass |
| SQLite     | -         | -    | test_introspection.db | -        | -        |

#### SSH Tunnel Tests (requires docker-compose-ssh.yml)

| Service            | SSH Port | Database Host | Database Port | Database | User     | Password |
| ------------------ | -------- | ------------- | ------------- | -------- | -------- | -------- |
| PostgreSQL via SSH | 2222     | postgres      | 5432          | testdb   | testuser | testpass |
| MySQL via SSH      | 2222     | mysql         | 3306          | testdb   | testuser | testpass |
| SSH User           | -        | -             | -             | -        | dblens   | password |

## Environment Variables

Configure tests with environment variables:

```bash
# PostgreSQL
export POSTGRES_HOST=localhost
export POSTGRES_PORT=5433

# MySQL
export MYSQL_HOST=localhost
export MYSQL_PORT=3307

cargo test --workspace --tests
```

## Test Coverage

### SQLite Tests (`integration_sqlite.rs`)

- Connection management
- Table introspection
- Column introspection
- Constraint detection
- Index detection
- Relationship inference
- Statistics collection
- Schema fingerprinting
- Knowledge store caching
- End-to-end workspace flow

### PostgreSQL Tests (`integration_postgresql.rs`)

- Connection management
- Table introspection with schemas
- Column introspection
- Constraint detection (foreign keys, primary keys)
- Index detection
- Relationship detection (explicit FKs)
- Statistics collection
- Version detection
- Introspection service integration
- Read-only mode

### SSH Tunnel Tests (`integration_ssh.rs`)

- SSH password authentication
- SSH key authentication (unencrypted and encrypted keys)
- PostgreSQL connections via SSH tunnel
- MySQL connections via SSH tunnel
- Tunnel lifecycle (establish and close)
- Concurrent SSH tunnels
- Column and relationship introspection through SSH
- Invalid credential handling

### Workspace Tests (`integration_workspace.rs`)

- Creating multiple workspaces
- Switching between workspaces
- Workspace isolation (snapshots, explanations, annotations)
- Deleting workspace and cascade cleanup
- Workspace renaming
- Database summaries
- Cache clearing per workspace

## Troubleshooting

### Database not running

```bash
# Check database status
cd dockertests
./compose.sh all status

# View logs
./compose.sh postgres logs
./compose.sh mysql logs

# Restart databases
./compose.sh all restart
```

### Connection refused

```bash
# Verify ports are correct
lsof -i :5433  # PostgreSQL
lsof -i :3307  # MySQL

# Check containers are running
docker ps | grep dblens
```

### Tests failing after schema changes

```bash
# Recreate databases with fresh data
cd dockertests
./compose.sh all clean
./compose.sh all up
```

## See Also

- [Docker Test Databases](../README.md) - Complete docker infrastructure documentation
- [PostgreSQL Testing Guide](POSTGRES_TESTING.md) - Detailed PostgreSQL testing guide
