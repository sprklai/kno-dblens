# PostgreSQL SSH Tunnel Testing Guide

This guide explains how to test PostgreSQL connections via SSH tunnel using Docker Compose.

## Architecture

```
┌─────────────────┐     SSH (2222)     ┌──────────────────┐
│   Your Host     │ ──────────────────> │  SSH Bastion    │
│  (localhost)    │                     │  (dblens@...)   │
└─────────────────┘                     └────────┬─────────┘
                                                 │
                                                 │ Internal Network
                                                 │ (postgres:5432)
                                                 ▼
                                         ┌──────────────────┐
                                         │   PostgreSQL     │
                                         │  (testdb/...)    │
                                         └──────────────────┘
```

## Quick Start

### 1. Start the Test Environment

```bash
cd dockertests/postgres
docker-compose -f docker-compose-ssh.yml up -d
```

### 2. Verify Services are Running

```bash
# Check all containers are healthy
docker-compose -f docker-compose-ssh.yml ps

# Check logs
docker-compose -f docker-compose-ssh.yml logs -f
```

### 3. Test SSH Connection

```bash
# Password authentication
ssh -p 2222 dblens@localhost
# Password: password

# Private key authentication (no passphrase)
ssh -p 2222 -i ../ssh-keys/id_rsa_test dblens@localhost

# Private key authentication (with passphrase)
ssh -p 2222 -i ../ssh-keys/testpassphrase dblens@localhost
# Passphrase: testpassphrase
```

### 4. Test Database Connection via SSH Tunnel

#### Method 1: Using SSH Command Line Tunnel

```bash
# Create SSH tunnel (backgrounded)
ssh -f -N -L 5433:postgres:5432 -p 2222 dblens@localhost

# Connect to PostgreSQL through the tunnel
psql -h localhost -p 5433 -U testuser -d testdb
# Password: testpass

# Kill the tunnel when done
pkill -f "5433:postgres:5432"
```

#### Method 2: Interactive SSH then psql

```bash
# SSH into bastion
ssh -p 2222 dblens@localhost

# From within SSH, connect to PostgreSQL
psql -h postgres -U testuser -d testdb
```

### 5. Stop the Environment

```bash
docker-compose -f docker-compose-ssh.yml down

# Remove volumes (clean slate)
docker-compose -f docker-compose-ssh.yml down -v
```

## DBLens Connection Settings

When configuring DBLens to connect via SSH tunnel:

### SSH Settings

| Field          | Value                |
| -------------- | -------------------- |
| SSH Host       | `localhost`          |
| SSH Port       | `2222`               |
| SSH Username   | `dblens`             |
| SSH Password   | `password`           |
| SSH Private Key| `../ssh-keys/id_rsa_test` |

### Database Settings

| Field          | Value           |
| -------------- | --------------- |
| Database Host  | `postgres`      |
| Database Port  | `5432`          |
| Database Name  | `testdb`        |
| Database User  | `testuser`      |
| Database Pass  | `testpass`      |

**Important**: When using SSH tunnel, the Database Host should be the internal hostname (`postgres`), NOT `localhost`. The SSH tunnel handles the routing.

## Test Data

The database is initialized with sample data (see `ssh_init.sql`):

- `users` table - 3 sample users
- `posts` table - 3 sample posts
- `comments` table - 3 sample comments

Query to verify:

```sql
SELECT u.username, p.title, c.content
FROM users u
LEFT JOIN posts p ON u.id = p.author_id
LEFT JOIN comments c ON p.id = c.post_id
ORDER BY u.id, p.id, c.id;
```

## Authentication Methods

### Password Authentication

```bash
psql -h localhost -p 5433 -U testuser -d testdb
# Password: testpass
```

### Private Key (No Passphrase)

```bash
# Create tunnel with key
ssh -f -N -i ../ssh-keys/id_rsa_test -L 5433:postgres:5432 -p 2222 dblens@localhost
```

### Private Key (With Passphrase)

```bash
# Create tunnel with encrypted key
ssh -f -N -i ../ssh-keys/testpassphrase -L 5433:postgres:5432 -p 2222 dblens@localhost
# Enter passphrase: testpassphrase
```

## Troubleshooting

### SSH Connection Refused

```bash
# Check SSH container logs
docker logs dblens-postgres-ssh-bastion

# Verify SSH is listening
docker exec dblens-postgres-ssh-bastion netstat -tuln | grep 2222
```

### Database Connection Fails

```bash
# From SSH bastion, test PostgreSQL connection
ssh -p 2222 dblens@localhost
# Then: psql -h postgres -U testuser -d testdb

# Check PostgreSQL logs
docker logs dblens-postgres-ssh
```

### Port Already in Use

Edit `docker-compose-ssh.yml` and change the port mapping:
```yaml
ports:
  - "2223:2222"  # Use 2223 instead of 2222
```

### Tunnel Creation Fails

```bash
# Verbose SSH to see what's happening
ssh -vvv -N -L 5433:postgres:5432 -p 2222 dblens@localhost

# Check if something is already using port 5433
lsof -i :5433
```

## Test Script

Save this as `test-ssh-tunnel.sh`:

```bash
#!/bin/bash
set -e

echo "Testing PostgreSQL SSH Tunnel..."

# 1. Start services
echo "Starting services..."
docker-compose -f docker-compose-ssh.yml up -d

# 2. Wait for health
echo "Waiting for services to be healthy..."
sleep 10

# 3. Create SSH tunnel
echo "Creating SSH tunnel..."
ssh -f -N -L 5433:postgres:5432 -p 2222 dblens@localhost

# 4. Test connection
echo "Testing database connection..."
psql -h localhost -p 5433 -U testuser -d testdb -c "SELECT version();"

# 5. Test query
echo "Running test query..."
psql -h localhost -p 5433 -U testuser -d testdb -c "SELECT COUNT(*) FROM users;"

# 6. Cleanup
echo "Cleaning up..."
pkill -f "5433:postgres:5432"
docker-compose -f docker-compose-ssh.yml down

echo "Test completed successfully!"
```

Make executable and run:
```bash
chmod +x test-ssh-tunnel.sh
./test-ssh-tunnel.sh
```

## Integration with Cargo Tests

```bash
# Start environment
cd dockertests/postgres
docker-compose -f docker-compose-ssh.yml up -d

# Run Rust integration tests
cd ../../src-tauri
cargo test --test integration_postgres_ssh -- --ignored

# Cleanup
cd ../dockertests/postgres
docker-compose -f docker-compose-ssh.yml down -v
```

## SSH Keys Reference

| File                | Purpose                      |
| ------------------- | ---------------------------- |
| `id_rsa_test`       | Unencrypted private key      |
| `testpassphrase`    | Encrypted private key        |
| `authorized_keys`   | Authorized public keys       |
| `ssh_host_rsa_key`  | SSH server host key          |
