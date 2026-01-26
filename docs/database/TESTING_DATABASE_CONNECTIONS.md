# Testing Database Connections

This document covers comprehensive testing procedures for database connections in Kno, including local, Docker-based, and remote testing.

**Table of Contents**

- [Overview](#overview)
- [Testing Environments](#testing-environments)
- [Local Database Testing](#local-database-testing)
- [Docker Database Testing](#docker-database-testing)
- [SSH Tunnel Testing](#ssh-tunnel-testing)
- [Integration Testing](#integration-testing)
- [Manual Testing Checklist](#manual-testing-checklist)
- [Automated Testing](#automated-testing)

---

## Overview

Kno supports testing database connections in multiple environments:

| Environment           | Purpose                  | Setup Time | Isolation |
| --------------------- | ------------------------ | ---------- | --------- |
| **Local**             | Development, quick tests | Instant    | None      |
| **Docker Direct**     | Containerized testing    | Fast       | Good      |
| **Docker SSH**        | Remote simulation        | Moderate   | Excellent |
| **Integration Tests** | CI/CD, regression        | Fast       | Complete  |

---

## Testing Environments

### Environment Comparison

```
┌─────────────────────────────────────────────────────────────────┐
│                    Testing Environments                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Local Database                                                  │
│  ├─ Direct installation (apt, brew)                             │
│  ├─ System-wide service                                         │
│  └─ Shared with other apps                                      │
│                                                                 │
│  Docker Direct Access                                           │
│  ├─ Isolated containers                                         │
│  ├─ Exposed ports to host                                       │
│  ├─ Easy cleanup (docker down)                                  │
│  └─ Consistent test data                                        │
│                                                                 │
│  Docker SSH Tunnel Mode                                         │
│  ├─ Bastion host simulation                                     │
│  ├─ Internal Docker network                                     │
│  ├─ SSH tunnel required                                         │
│  └─ Production-like setup                                       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Local Database Testing

### PostgreSQL Local Testing

**Installation:**

```bash
# macOS
brew install postgresql@17
brew services start postgresql@17

# Ubuntu/Debian
sudo apt update
sudo apt install postgresql-17
sudo systemctl start postgresql

# Windows
# Download installer from postgresql.org
```

**Setup Test Database:**

```bash
# Create test user and database
psql -U postgres <<EOF
CREATE USER testuser WITH PASSWORD 'testpass';
CREATE DATABASE testdb OWNER testuser;
GRANT ALL PRIVILEGES ON DATABASE testdb TO testuser;
\c testdb
GRANT ALL ON SCHEMA public TO testuser;
EOF
```

**Test Connection:**

```bash
# Command line test
psql -h localhost -p 5432 -U testuser -d testdb
# Password: testpass

# Verify connection
psql -h localhost -p 5432 -U testuser -d testdb -c "SELECT version();"
```

**Kno Configuration:**

```typescript
{
  type: "PostgreSQL",
  host: "localhost",
  port: 5432,
  database: "testdb",
  username: "testuser",
  password: "testpass",
  use_ssl: false
}
```

---

### MySQL Local Testing

**Installation:**

```bash
# macOS
brew install mysql
brew services start mysql

# Ubuntu/Debian
sudo apt update
sudo apt install mysql-server
sudo systemctl start mysql

# Windows
# Download installer from mysql.com
```

**Setup Test Database:**

```bash
# Create test user and database
mysql -u root <<EOF
CREATE USER 'testuser'@'localhost' IDENTIFIED BY 'testpass';
CREATE DATABASE testdb;
GRANT ALL PRIVILEGES ON testdb.* TO 'testuser'@'localhost';
FLUSH PRIVILEGES;
EOF
```

**Test Connection:**

```bash
# Command line test
mysql -h localhost -P 3306 -u testuser -p testdb
# Password: testpass

# Verify connection
mysql -h localhost -P 3306 -u testuser -ptestpass testdb -e "SELECT VERSION();"
```

**Kno Configuration:**

```typescript
{
  type: "MySQL",
  host: "localhost",
  port: 3306,
  database: "testdb",
  username: "testuser",
  password: "testpass",
  use_ssl: false
}
```

---

### SQLite Local Testing

**Setup:**

```bash
# SQLite is embedded, no installation needed

# Create test database
sqlite3 /tmp/testdb.db <<EOF
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE
);
INSERT INTO users (name, email) VALUES ('Alice', 'alice@example.com');
INSERT INTO users (name, email) VALUES ('Bob', 'bob@example.com');
EOF
```

**Test Connection:**

```bash
# Command line test
sqlite3 /tmp/testdb.db

# Run query
sqlite3 /tmp/testdb.db "SELECT * FROM users;"
```

**Kno Configuration:**

```typescript
{
  type: "SQLite",
  path: "/tmp/testdb.db",
  read_only: true
}
```

---

## Docker Database Testing

### Docker Direct Access Mode

**Quick Start:**

```bash
cd dockertests

# Start PostgreSQL
./compose.sh postgres up

# Start MySQL
./compose.sh mysql up

# Start all
./compose.sh all up
```

**Connection Parameters:**

| Database   | Host      | Port | Database | User     | Password |
| ---------- | --------- | ---- | -------- | -------- | -------- |
| PostgreSQL | localhost | 5433 | testdb   | testuser | testpass |
| MySQL      | localhost | 3307 | testdb   | testuser | testpass |

**Verify Containers:**

```bash
# Check running containers
docker ps

# Check logs
./compose.sh postgres logs
./compose.sh mysql logs

# Check health status
docker ps --format "table {{.Names}}\t{{.Status}}"
```

**Test Connections:**

```bash
# PostgreSQL
psql -h localhost -p 5433 -U testuser -d testdb
# Password: testpass

# MySQL
mysql -h localhost -P 3307 -u testuser -p testdb
# Password: testpass
```

**Kno Connection Tests:**

```typescript
// PostgreSQL
{
  type: "PostgreSQL",
  host: "localhost",
  port: 5433,  // Note: 5433, not 5432
  database: "testdb",
  username: "testuser",
  password: "testpass",
  use_ssl: false
}

// MySQL
{
  type: "MySQL",
  host: "localhost",
  port: 3307,  // Note: 3307, not 3306
  database: "testdb",
  username: "testuser",
  password: "testpass",
  use_ssl: false
}
```

**Stop Containers:**

```bash
./compose.sh postgres down
./compose.sh mysql down
./compose.sh all down
```

---

### Docker SSH Tunnel Mode

**Quick Start:**

```bash
cd dockertests

# Start SSH environment
docker-compose -f docker-compose-ssh.yml up -d

# Check status
docker-compose -f docker-compose-ssh.yml ps
```

**Environment Components:**

| Container       | Purpose             | Port            |
| --------------- | ------------------- | --------------- |
| kno-ssh-bastion | SSH bastion host    | 2222 (SSH)      |
| kno-postgres    | PostgreSQL database | 5434 (external) |
| kno-mysql       | MySQL database      | 3308 (external) |

**Test SSH Connection:**

```bash
# Clear old host key
ssh-keygen -f ~/.ssh/known_hosts -R "[localhost]:2222" 2>/dev/null

# Test password authentication
ssh -p 2222 kno@localhost
# Password: password

# From SSH session, test database access
psql -h postgres -U testuser -d testdb
# Password: testpass
```

**Kno SSH Tunnel Configuration:**

```typescript
// PostgreSQL via SSH tunnel
{
  type: "PostgreSQL",
  host: "postgres",  // Internal hostname
  port: 5432,
  database: "testdb",
  username: "testuser",
  password: "testpass",
  use_ssl: false,
  ssh_tunnel: {
    host: "localhost",
    port: 2222,
    username: "kno",
    auth: {
      type: "Password",
      password: "password"
    }
  }
}

// MySQL via SSH tunnel
{
  type: "MySQL",
  host: "mysql",  // Internal hostname
  port: 3306,
  database: "testdb",
  username: "testuser",
  password: "testpass",
  use_ssl: false,
  ssh_tunnel: {
    host: "localhost",
    port: 2222,
    username: "kno",
    auth: {
      type: "Password",
      password: "password"
    }
  }
}
```

**SSH Private Key Authentication:**

```bash
# Generate test key
ssh-keygen -t rsa -b 4096 -f dockertests/ssh-keys/id_rsa_test -N ""

# Copy public key to SSH bastion
docker cp dockertests/ssh-keys/id_rsa_test.pub kno-ssh-bastion:/tmp/
docker exec kno-ssh-bastion bash -c "mkdir -p ~/.ssh && cat /tmp/id_rsa_test.pub >> ~/.ssh/authorized_keys"

# Test private key authentication
ssh -p 2222 -i dockertests/ssh-keys/id_rsa_test kno@localhost
```

```typescript
// Kno configuration with private key
{
  type: "PostgreSQL",
  // ... database config
  ssh_tunnel: {
    host: "localhost",
    port: 2222,
    username: "kno",
    auth: {
      type: "PrivateKey",
      keyPath: "/path/to/dockertests/ssh-keys/id_rsa_test",
      passphrase: ""  // Empty if key has no passphrase
    }
  }
}
```

**Stop SSH Environment:**

```bash
docker-compose -f docker-compose-ssh.yml down

# Or with volumes (deletes data)
docker-compose -f docker-compose-ssh.yml down -v
```

---

## SSH Tunnel Testing

### Manual SSH Tunnel Testing

**Create SSH Tunnel:**

```bash
# PostgreSQL tunnel
ssh -f -N -L 5434:postgres.internal:5432 user@bastion

# MySQL tunnel
ssh -f -N -L 3308:mysql.internal:3306 user@bastion

# With custom port
ssh -f -N -L 15432:db.example.com:5432 -p 2222 user@bastion
```

**Test Tunnel:**

```bash
# PostgreSQL
psql -h localhost -p 5434 -U user -d mydb

# MySQL
mysql -h localhost -P 3308 -u user -p mydb
```

**Kill Tunnel:**

```bash
# Find tunnel process
ps aux | grep "ssh.*5434"

# Kill tunnel
pkill -f "5434:postgres.internal:5432"

# Or by PID
kill <PID>
```

### SSH Tunnel Debugging

**Verbose SSH Connection:**

```bash
# Connect with verbose output
ssh -v -p 2222 user@localhost

# Look for:
# - Authentication success
# - Channel opening
# - Port forwarding
```

**Test Tunnel Forwarding:**

```bash
# Create tunnel in foreground (no -f flag)
ssh -N -L 5434:postgres:5432 -p 2222 kno@localhost

# Keep this terminal open, test connection in another terminal:
psql -h localhost -p 5434 -U testuser -d testdb

# Watch for connection messages in SSH terminal
```

---

## Integration Testing

### Running Integration Tests

**PostgreSQL Tests:**

```bash
# Start test database
cd dockertests
./compose.sh postgres up

# Run tests
cd ../src-tauri
cargo test --test integration_postgresql

# Run specific test
cargo test --test integration_postgresql test_postgresql_connection

# Run with output
cargo test --test integration_postgresql -- --nocapture
```

**MySQL Tests:**

```bash
# Start test database
cd dockertests
./compose.sh mysql up

# Run tests
cd ../src-tauri
cargo test --test integration_mysql

# Run specific test
cargo test --test integration_mysql test_mysql_connection
```

**SQLite Tests:**

```bash
# No database setup needed
cd src-tauri
cargo test --test integration_sqlite
```

**All Tests:**

```bash
# Start all databases
cd dockertests
./compose.sh all up

# Run all integration tests
cd ../src-tauri
cargo test --tests
```

### Test Coverage

**PostgreSQL Provider Tests:**

- ✅ Connection establishment
- ✅ Table introspection
- ✅ Column metadata
- ✅ Constraint detection
- ✅ Index introspection
- ✅ Relationship detection
- ✅ Table statistics
- ✅ Column statistics
- ✅ Database version
- ✅ Read-only mode

**MySQL Provider Tests:**

- ✅ Connection establishment
- ✅ Table introspection
- ✅ Column metadata
- ✅ Constraint detection
- ✅ Index introspection
- ✅ Relationship detection
- ✅ Table statistics
- ✅ Column statistics
- ✅ Database version
- ✅ Read-only mode

**SQLite Provider Tests:**

- ✅ Connection establishment
- ✅ Table introspection
- ✅ Column metadata
- ✅ Constraint detection
- ✅ Index introspection
- ✅ Relationship detection
- ✅ Table statistics
- ✅ Column statistics
- ✅ Read-only mode

---

## Manual Testing Checklist

### Pre-Connection Checks

```
□ Database server is running
□ Database is accessible from host
□ User exists and has password
□ Database exists
□ User has database permissions
□ Port is not blocked by firewall
□ SSH tunnel (if needed) is established
□ SSL certificates (if needed) are valid
```

### Connection Test Steps

**1. Network Connectivity**

```bash
# Test host reachability
ping db.example.com

# Test port accessibility
nc -zv db.example.com 5432
telnet db.example.com 5432
```

**2. Database Authentication**

```bash
# PostgreSQL
psql -h db.example.com -p 5432 -U testuser -d testdb

# MySQL
mysql -h db.example.com -P 3306 -u testuser -p testdb
```

**3. Schema Access**

```bash
# PostgreSQL
psql -h db.example.com -p 5432 -U testuser -d testdb -c "\dt"

# MySQL
mysql -h db.example.com -P 3306 -u testuser -ptestpass testdb -e "SHOW TABLES;"
```

**4. Kno Connection Test**

```typescript
// Use Kno's test connection feature
// In UI: Click "Test Connection" button
// Or via command:
await test_connection_command(config);
```

### Post-Connection Checks

```
□ Connection established without errors
□ Database version detected
□ Schema tables loaded
□ Table columns accessible
□ Relationships detected
□ Statistics calculated
□ Read-only mode working (if enabled)
□ Connection can be closed cleanly
```

### SSH Tunnel Testing Checklist

```
□ SSH server is accessible
□ SSH authentication works
□ Private key has correct permissions (0600)
□ SSH tunnel establishes successfully
□ Local port is assigned
□ Database accessible through tunnel
□ Tunnel stays stable during queries
□ Tunnel closes cleanly on disconnect
```

---

## Automated Testing

### CI/CD Integration

**Docker Compose for CI:**

```yaml
# .github/workflows/test-databases.yml
name: Test Database Connections

on: [push, pull_request]

jobs:
  test-postgresql:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_USER: testuser
          POSTGRES_PASSWORD: testpass
          POSTGRES_DB: testdb
        ports:
          - 5432:5432
    steps:
      - uses: actions/checkout@v3
      - name: Run PostgreSQL tests
        run: cargo test --test integration_postgresql

  test-mysql:
    runs-on: ubuntu-latest
    services:
      mysql:
        image: mysql:8
        env:
          MYSQL_ROOT_PASSWORD: rootpass
          MYSQL_DATABASE: testdb
          MYSQL_USER: testuser
          MYSQL_PASSWORD: testpass
        ports:
          - 3306:3306
    steps:
      - uses: actions/checkout@v3
      - name: Run MySQL tests
        run: cargo test --test integration_mysql
```

### Local Test Script

```bash
#!/bin/bash
# test-all-databases.sh

set -e

echo "Starting all test databases..."
cd dockertests
./compose.sh all up

echo "Waiting for databases to be ready..."
sleep 10

echo "Running PostgreSQL tests..."
cd ../src-tauri
cargo test --test integration_postgresql

echo "Running MySQL tests..."
cargo test --test integration_mysql

echo "Running SQLite tests..."
cargo test --test integration_sqlite

echo "Stopping databases..."
cd ../dockertests
./compose.sh all down

echo "All tests passed!"
```

### Connection Health Check Script

```bash
#!/bin/bash
# health-check.sh

check_postgresql() {
  local host=$1
  local port=$2
  local user=$3
  local db=$4

  echo "Checking PostgreSQL at $host:$port..."
  psql -h "$host" -p "$port" -U "$user" -d "$db" -c "SELECT 1;" > /dev/null 2>&1
  if [ $? -eq 0 ]; then
    echo "✓ PostgreSQL is healthy"
    return 0
  else
    echo "✗ PostgreSQL is unhealthy"
    return 1
  fi
}

check_mysql() {
  local host=$1
  local port=$2
  local user=$3
  local db=$4

  echo "Checking MySQL at $host:$port..."
  mysql -h "$host" -P "$port" -u "$user" -p"$db" -e "SELECT 1;" > /dev/null 2>&1
  if [ $? -eq 0 ]; then
    echo "✓ MySQL is healthy"
    return 0
  else
    echo "✗ MySQL is unhealthy"
    return 1
  fi
}

# Run checks
check_postgresql localhost 5433 testuser testdb
check_mysql localhost 3307 testuser testdb
```

---

## Performance Testing

### Connection Speed Tests

```bash
# PostgreSQL connection time
time psql -h localhost -p 5432 -U testuser -d testdb -c "SELECT 1;"

# MySQL connection time
time mysql -h localhost -P 3306 -u testuser -ptestpass testdb -e "SELECT 1;"

# SSH tunnel establishment time
time ssh -f -N -L 5434:postgres:5432 user@bastion
```

### Schema Introspection Performance

```sql
-- PostgreSQL: Check introspection query speed
EXPLAIN ANALYZE
SELECT
  t.table_name,
  c.column_name,
  c.data_type
FROM information_schema.tables t
JOIN information_schema.columns c ON t.table_name = c.table_name
WHERE t.table_schema = 'public'
ORDER BY t.table_name, c.ordinal_position;

-- MySQL: Check introspection query speed
EXPLAIN
SELECT
  TABLE_NAME,
  COLUMN_NAME,
  DATA_TYPE
FROM information_schema.TABLES t
JOIN information_schema.COLUMNS c ON t.TABLE_NAME = c.TABLE_NAME
WHERE t.TABLE_SCHEMA = 'testdb'
ORDER BY t.TABLE_NAME, c.ORDINAL_POSITION;
```

---

## See Also

- [Database Connection Methods](./DATABASE_CONNECTION_METHODS.md) - Connection methods reference
- [Database Connection Problems](./DATABASE_CONNECTION_PROBLEMS.md) - Troubleshooting guide
- [Giant Database Handling](./GIANT_DATABASE_HANDLING.md) - Large database strategies
- [SSH Tunnel Support](../network/SSH_TUNNEL.md) - SSH tunnel documentation
