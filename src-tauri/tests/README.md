# Integration Tests

Rust integration tests for database providers.

## Directory Structure

```
src-tauri/tests/
├── fixtures/                  # Shared test fixtures
├── integration_sqlite.rs      # SQLite integration tests
├── integration_postgresql.rs  # PostgreSQL integration tests
├── integration_ssh.rs         # SSH tunnel integration tests
├── integration_workspace.rs   # Workspace integration tests
└── README.md                  # This file
```

## Quick Start

### 1. Start Test Databases

The Docker test infrastructure has been moved to the `dockertests/` directory at the project root.

For SSH tunnel tests, use the SSH environment:

```bash
cd dockertests
docker-compose -f docker-compose-ssh.yml up -d
```

For other tests, use the individual databases:

```bash
# Start all test databases
cd dockertests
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
cargo test --tests

# Run specific test suites
cargo test --test integration_sqlite
cargo test --test integration_postgresql
cargo test --test integration_ssh -- --ignored
cargo test --test integration_workspace
```

### 3. Stop Test Databases

```bash
cd dockertests
./compose.sh all down

# Or clean with volumes
./compose.sh all clean
```

## Test Databases

For detailed information about test databases, see [dockertests/README.md](../../dockertests/README.md).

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

cargo test --tests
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

### PostgreSQL Tests (`integration_postgresql.rs`)

- Connection management
- Table introspection with schemas
- Column introspection
- Constraint detection (foreign keys, primary keys)
- Index detection
- Relationship detection (explicit FKs)
- Statistics collection
- Version detection

### SSH Tunnel Tests (`integration_ssh.rs`)

- SSH password authentication
- SSH key authentication (unencrypted and encrypted keys)
- PostgreSQL connections via SSH tunnel
- MySQL connections via SSH tunnel
- Tunnel lifecycle (establish and close)
- Concurrent SSH tunnels
- Column and relationship introspection through SSH

### Workspace Tests (`integration_workspace.rs`)

- Cross-database functionality
- Workspace management
- Credential storage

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

- [Docker Test Databases](../../dockertests/README.md) - Complete docker infrastructure documentation
- [PostgreSQL Testing Guide](POSTGRES_TESTING.md) - Detailed PostgreSQL testing guide
