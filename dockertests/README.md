# DBLens Docker Test Environments

This directory contains Docker Compose configurations for testing DBLens with various databases.

## Quick Start

```bash
# Start SSH tunnel test environment (recommended for SSH testing)
./compose.sh postgres up    # Start PostgreSQL
./compose.sh mysql up       # Start MySQL
./compose.sh sqlite up      # Start SQLite
./compose.sh all up         # Start all databases
```

## Test Environments

### 1. SSH Tunnel Testing (`docker-compose-ssh.yml`)

Complete environment for testing SSH tunnel functionality with:

- **SSH Bastion Host** (`ssh-bastion`): Port 2222, user `dblens`, password `password`
- **PostgreSQL**: Port 5434 (exposed), `testdb`/`testuser`/`testpass`
- **MySQL**: Port 3308 (exposed), `testdb`/`testuser`/`testpass`

Start SSH test environment:

```bash
cd dockertests
docker-compose -f docker-compose-ssh.yml up -d
```

Stop SSH test environment:

```bash
docker-compose -f docker-compose-ssh.yml down
```

### 2. Individual Database Testing

Each database has its own directory with:

- `docker-compose.yml` - Standalone database configuration
- `docker-compose-ssh.yml` - Database with SSH bastion host for tunnel testing
- `init.sql` or `init.sh` - Database initialization script
- `ssh_init.sql` - Simplified schema for SSH tunnel testing (PostgreSQL/MySQL)
- `README.md` - Detailed testing guide for that database

#### PostgreSQL

**Standalone (direct access):**

```bash
./compose.sh postgres up      # Start
./compose.sh postgres down    # Stop
./compose.sh postgres logs    # View logs
```

Direct access: `psql -h localhost -p 5433 -U testuser -d testdb`

**SSH Tunnel Testing:**

```bash
cd postgres
docker-compose -f docker-compose-ssh.yml up -d   # Start
docker-compose -f docker-compose-ssh.yml down    # Stop
./test-ssh-tunnel.sh                             # Run automated test
```

See [postgres/README.md](postgres/README.md) for detailed SSH tunnel testing guide.

#### MySQL

```bash
./compose.sh mysql up         # Start
./compose.sh mysql down       # Stop
./compose.sh mysql logs       # View logs
```

Direct access: `mysql -h localhost -P 3307 -u testuser -p testdb`

#### SQLite

```bash
./compose.sh sqlite up        # Start
./compose.sh sqlite down      # Stop
```

## Running Integration Tests

### SSH Tunnel Tests

```bash
cd /path/to/dblens

# Start SSH test environment first
cd dockertests
docker-compose -f docker-compose-ssh.yml up -d

# Run SSH integration tests
cd ../src-tauri
cargo test --test integration_ssh -- --ignored

# Cleanup
cd ../dockertests
docker-compose -f docker-compose-ssh.yml down
```

### General Integration Tests

```bash
# Start required database
cd dockertests
./compose.sh postgres up

# Run tests
cd ../src-tauri
cargo test --test integration_postgresql -- --ignored

# Cleanup
cd ../dockertests
./compose.sh postgres down
```

## SSH Connection Examples

### Password Authentication

```bash
ssh -p 2222 dblens@localhost
# Password: password
```

### Private Key Authentication

```bash
# Unencrypted key
ssh -p 2222 -i ssh-keys/id_rsa_test dblens@localhost

# Encrypted key (passphrase: testpassphrase)
ssh -p 2222 -i ssh-keys/testpassphrase dblens@localhost
```

## Database Connection via SSH Tunnel

From DBLens, configure for SSH tunneling:

**PostgreSQL via SSH:**

- SSH Host: `localhost`
- SSH Port: `2222`
- SSH Username: `dblens`
- Database Host: `postgres`
- Database Port: `5432`
- Database Name: `testdb`

**MySQL via SSH:**

- SSH Host: `localhost`
- SSH Port: `2222`
- SSH Username: `dblens`
- Database Host: `mysql`
- Database Port: `3306`
- Database Name: `testdb`

## Test SSH Keys

Located in `ssh-keys/`:

| File               | Description                                          |
| ------------------ | ---------------------------------------------------- |
| `id_rsa_test`      | Unencrypted private key                              |
| `testpassphrase`   | Encrypted private key (passphrase: `testpassphrase`) |
| `authorized_keys`  | Public keys for SSH access                           |
| `ssh_host_rsa_key` | Host key for SSH server                              |

## Troubleshooting

### Port Conflicts

If ports are already in use, modify the port mappings in the appropriate `docker-compose.yml`.

### SSH Connection Refused

```bash
docker logs dblens-ssh-bastion
```

### Database Connection Fails

```bash
# Check database logs
docker logs dblens-postgres
docker logs dblens-mysql

# Test from SSH bastion
ssh -p 2222 dblens@localhost
# Then: psql -h postgres -U testuser -d testdb
```

### Health Checks

```bash
docker-compose -f docker-compose-ssh.yml ps
```

## Clean Up

Remove all containers and volumes:

```bash
# SSH environment
docker-compose -f docker-compose-ssh.yml down -v

# Individual databases
./compose.sh postgres clean
./compose.sh mysql clean
./compose.sh sqlite clean
```
