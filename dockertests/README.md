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

## Connection Parameters Reference

### Direct Database Connections

| Database   | Host      | Port | Database Name         | Username | Password | Notes                                    |
| ---------- | --------- | ---- | --------------------- | -------- | -------- | ---------------------------------------- |
| PostgreSQL | localhost | 5433 | test_introspection    | testuser | testpass | Default test database for direct access   |
| MySQL      | localhost | 3307 | test_introspection    | testuser | testpass | Default test database for direct access   |
| SQLite     | -         | -    | test_introspection.db | -        | -        | File located in `sqlite/test-data/`       |

### SSH Tunnel Connections

#### SSH Bastion Host

| Parameter   | Value                |
| ----------- | -------------------- |
| SSH Host    | localhost            |
| SSH Port    | 2222                 |
| SSH User    | dblens               |
| SSH Password| password             |
| SSH Key Path| `ssh-keys/id_rsa_test` |

#### Databases Behind SSH Tunnel

| Database   | Database Host | Database Port | Database Name | Username | Password | Notes                                          |
| ---------- | ------------- | ------------- | ------------- | -------- | -------- | ---------------------------------------------- |
| PostgreSQL | postgres      | 5432          | testdb        | testuser | testpass | Accessible via SSH tunnel on port 2222         |
| MySQL      | mysql         | 3306          | testdb        | testuser | testpass | Accessible via SSH tunnel on port 2222         |

**Important**: When using SSH tunnel, the Database Host should be the internal hostname (`postgres` or `mysql`), NOT `localhost`. The SSH tunnel handles the routing.

## SSH Configuration by Database

### PostgreSQL SSH Setup

#### Architecture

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

#### DBLens Connection Settings

**SSH Settings:**
| Field       | Value      |
| ----------- | ---------- |
| SSH Host    | localhost  |
| SSH Port    | 2222       |
| SSH Username| dblens     |
| SSH Password| password   |

**Database Settings:**
| Field         | Value  |
| ------------- | ------ |
| Database Host | postgres |
| Database Port | 5432   |
| Database Name | testdb |
| Database User | testuser |
| Database Pass | testpass |

#### Command Line Testing

```bash
# Start SSH test environment
docker-compose -f docker-compose-ssh.yml up -d

# Test SSH connection
ssh -p 2222 dblens@localhost
# Password: password

# Create SSH tunnel (manual)
ssh -f -N -L 5434:postgres:5432 -p 2222 dblens@localhost

# Connect to PostgreSQL through the tunnel
psql -h localhost -p 5434 -U testuser -d testdb
# Password: testpass

# Kill the tunnel when done
pkill -f "5434:postgres:5432"

# Stop environment
docker-compose -f docker-compose-ssh.yml down
```

### MySQL SSH Setup

#### DBLens Connection Settings

**SSH Settings:**
| Field       | Value      |
| ----------- | ---------- |
| SSH Host    | localhost  |
| SSH Port    | 2222       |
| SSH Username| dblens     |
| SSH Password| password   |

**Database Settings:**
| Field         | Value  |
| ------------- | ------ |
| Database Host | mysql |
| Database Port | 3306   |
| Database Name | testdb |
| Database User | testuser |
| Database Pass | testpass |

#### Command Line Testing

```bash
# Start SSH test environment
docker-compose -f docker-compose-ssh.yml up -d

# Test SSH connection
ssh -p 2222 dblens@localhost

# Create SSH tunnel (manual)
ssh -f -N -L 3309:mysql:3306 -p 2222 dblens@localhost

# Connect to MySQL through the tunnel
mysql -h localhost -P 3309 -u testuser -p testdb
# Password: testpass

# Kill the tunnel when done
pkill -f "3309:mysql:3306"

# Stop environment
docker-compose -f docker-compose-ssh.yml down
```

### SQLite Setup

SQLite does not use SSH tunnels. The database file is generated directly:

```bash
# Start SQLite container to generate test database
./compose.sh sqlite up

# Database file location
ls -la sqlite/test-data/test_introspection.db

# Stop when done
./compose.sh sqlite down
```

## SSH Authentication Methods

### Password Authentication

```bash
ssh -p 2222 dblens@localhost
# Password: password
```

### Private Key Authentication (No Passphrase)

```bash
ssh -p 2222 -i ssh-keys/id_rsa_test dblens@localhost
```

### Private Key Authentication (With Passphrase)

```bash
ssh -p 2222 -i ssh-keys/testpassphrase dblens@localhost
# Passphrase: testpassphrase
```

## Test SSH Keys Reference

| File               | Description                                          |
| ------------------ | ---------------------------------------------------- |
| `id_rsa_test`      | Unencrypted private key                              |
| `testpassphrase`   | Encrypted private key (passphrase: `testpassphrase`) |
| `authorized_keys`  | Public keys for SSH access                           |
| `ssh_host_rsa_key` | Host key for SSH server                              |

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
- `init.sql` or `init.sh` - Database initialization script
- `README.md` - Detailed testing guide for that database

#### PostgreSQL

**Standalone (direct access):**

```bash
./compose.sh postgres up      # Start
./compose.sh postgres down    # Stop
./compose.sh postgres logs    # View logs
```

Direct access: `psql -h localhost -p 5433 -U testuser -d test_introspection`

**SSH Tunnel Testing:**

```bash
cd postgres
docker-compose -f docker-compose-ssh.yml up -d   # Start
docker-compose -f docker-compose-ssh.yml down    # Stop
```

See [postgres/README.md](postgres/README.md) for detailed SSH tunnel testing guide.

#### MySQL

```bash
./compose.sh mysql up         # Start
./compose.sh mysql down       # Stop
./compose.sh mysql logs       # View logs
```

Direct access: `mysql -h localhost -P 3307 -u testuser -p test_introspection`

#### SQLite

```bash
./compose.sh sqlite up        # Start
./compose.sh sqlite down      # Stop
```

Database file: `sqlite/test-data/test_introspection.db`

## Running Integration Tests

### SSH Tunnel Tests

```bash
# Start SSH test environment first
docker-compose -f docker-compose-ssh.yml up -d

# Run SSH integration tests
cargo test -p dblens-integration-tests integration_ssh -- --ignored

# Cleanup
docker-compose -f docker-compose-ssh.yml down
```

### General Integration Tests

```bash
# Start required database
./compose.sh postgres up

# Run tests
cargo test -p dblens-integration-tests integration_postgresql

# Cleanup
./compose.sh postgres down
```

For complete testing documentation, see [tests/README.md](tests/README.md).

## Troubleshooting

### Port Conflicts

If ports are already in use, modify the port mappings in the appropriate `docker-compose.yml`:

```yaml
ports:
  - "5434:5432"  # Change 5434 to another port if needed
```

### SSH Connection Refused

```bash
# Check SSH container logs
docker logs dblens-ssh-bastion

# Verify SSH is listening
docker exec dblens-ssh-bastion netstat -tuln | grep 2222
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
