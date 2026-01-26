# Kno Docker Test Environments

This directory contains Docker Compose configurations for testing Kno with various databases.

**Table of Contents**

- [Overview](#overview)
- [Mode 1: Direct Access Testing](#mode-1-direct-access-testing)
  - [Quick Start](#quick-start)
  - [Connection Parameters](#connection-parameters)
  - [Database-Specific Guides](#database-specific-guides)
- [Mode 2: SSH Tunnel Testing](#mode-2-ssh-tunnel-testing)
  - [Quick Start](#quick-start-1)
  - [Step-by-Step Setup](#step-by-step-setup)
  - [Connection Parameters](#connection-parameters-1)
  - [Database-Specific Guides](#database-specific-guides-1)
  - [SSH Authentication Methods](#ssh-authentication-methods)
- [Testing Integration](#testing-integration)
- [Troubleshooting](#troubleshooting)
  - [Port Conflicts](#port-conflicts)
  - [SSH Host Key Verification Failed](#ssh-host-key-verification-failed)
  - [SSH Permission Denied](#ssh-permission-denied)
  - [SSH Connection Refused](#ssh-connection-refused)
  - [Database Connection Fails](#database-connection-fails)
  - [Hostname Not Found](#hostname-not-found-could-not-translate-host-name)
  - [Health Checks](#health-checks)
- [Clean Up](#clean-up)

## Overview

There are two distinct testing environments that can run **simultaneously** (they use different container names and ports):

| Feature | Direct Access Mode | SSH Tunnel Mode |
| -------- | ------------------ | --------------- |
| **Use Case** | Quick local testing | SSH connection testing |
| **Command** | `./compose.sh <db> up` | `docker-compose -f docker-compose-ssh.yml up -d` |
| **PostgreSQL Container** | `kno-postgres-test` | `kno-postgres` |
| **MySQL Container** | `kno-mysql-test` | `kno-mysql` |
| **PostgreSQL Port** | 5433 | 5434 |
| **MySQL Port** | 3307 | 3308 |
| **Database Name** | `testdb` | `testdb` |
| **SSH Bastion** | None | `kno-ssh-bastion` (port 2222) |
| **Credentials** | `testuser`/`testpass` | `testuser`/`testpass` |
| **Can Run Together** | Yes (with SSH) | Yes (with Direct) |

**Key Point**: Both environments are completely isolated and can run simultaneously without conflicts.

---

## Mode 1: Direct Access Testing

Quick local testing without SSH. Databases are directly accessible on localhost ports.

> **Note**: In Direct Access mode, databases are accessible on `localhost` using the exposed ports (5433 for PostgreSQL, 3307 for MySQL).

### Quick Start

```bash
# Start individual databases
./compose.sh postgres up    # Start PostgreSQL on port 5433
./compose.sh mysql up       # Start MySQL on port 3307
./compose.sh sqlite up      # Start SQLite (generates db file)

# Start all at once
./compose.sh all up

# Stop databases
./compose.sh postgres down
./compose.sh mysql down
./compose.sh sqlite down
./compose.sh all down
```

### Connection Parameters

| Database | Host | Port | Database Name | Username | Password |
| -------- | ---- | ---- | ------------- | -------- | -------- |
| PostgreSQL | localhost | 5433 | testdb | testuser | testpass |
| MySQL | localhost | 3307 | testdb | testuser | testpass |
| SQLite | - | - | testdb.db | - | - |

#### Quick Connection Test

```bash
# PostgreSQL
psql -h localhost -p 5433 -U testuser -d testdb
# Password: testpass

# MySQL
mysql -h localhost -P 3307 -u testuser -p testdb
# Password: testpass

# SQLite (file location)
sqlite3 sqlite/test-data/testdb.db
```

### Database-Specific Guides

#### PostgreSQL (Direct Access)

```bash
./compose.sh postgres up      # Start kno-postgres-test on port 5433
./compose.sh postgres down    # Stop
./compose.sh postgres logs    # View logs
./compose.sh postgres status  # Check status
```

#### MySQL (Direct Access)

```bash
./compose.sh mysql up         # Start kno-mysql-test on port 3307
./compose.sh mysql down       # Stop
./compose.sh mysql logs       # View logs
./compose.sh mysql status     # Check status
```

#### SQLite (Direct Access)

```bash
./compose.sh sqlite up        # Generate test database file
./compose.sh sqlite down      # Stop container
```

Database file: `sqlite/test-data/testdb.db`

---

## Mode 2: SSH Tunnel Testing

Testing databases accessible through an SSH bastion host. Simulates real-world remote database scenarios.

> **IMPORTANT**: In SSH Tunnel mode, databases use internal Docker hostnames (`postgres`, `mysql`) that only work from within the SSH bastion session or through SSH tunnels. These hostnames will NOT work from your host machine.

### Quick Start

```bash
# Start SSH environment
docker-compose -f docker-compose-ssh.yml up -d

# Test SSH connection
ssh -p 2222 kno@localhost
# Password: password

# Stop SSH environment
docker-compose -f docker-compose-ssh.yml down
```

### Step-by-Step Setup

#### 1. Start the SSH Environment

```bash
cd dockertests
docker-compose -f docker-compose-ssh.yml up -d
```

This starts three containers:
- `kno-ssh-bastion` - SSH bastion host on port 2222
- `kno-postgres` - PostgreSQL on port 5434 (internal port 5432)
- `kno-mysql` - MySQL on port 3308 (internal port 3306)

#### 2. Verify Containers Are Running

```bash
docker-compose -f docker-compose-ssh.yml ps
```

Expected output:
```
NAME                STATUS              PORTS
kno-ssh-bastion     running (healthy)   0.0.0.0:2222->22/tcp
kno-postgres        running (healthy)   0.0.0.0:5434->5432/tcp
kno-mysql           running (healthy)   0.0.0.0:3308->3306/tcp
```

#### 3. Test SSH Connection

```bash
# Clear old host key if needed
ssh-keygen -f "/home/$USER/.ssh/known_hosts" -R "[localhost]:2222" 2>/dev/null || true

# Test password authentication
ssh -p 2222 kno@localhost
# Password: password
```

#### 4. Test Database Access Through SSH

Once connected to the SSH bastion, you can access databases:

```bash
# FROM WITHIN SSH SESSION (not from your host!)
psql -h postgres -U testuser -d testdb
# Password: testpass

mysql -h mysql -u testuser -p testdb
# Password: testpass
```

> **Note**: The hostnames `postgres` and `mysql` only work from within the SSH bastion session because they are Docker internal hostnames.

#### 5. Create SSH Tunnel (Optional)

For applications that need a local port:

```bash
# Create tunnel to PostgreSQL
ssh -f -N -L 5434:postgres:5432 -p 2222 kno@localhost

# Connect through the tunnel
psql -h localhost -p 5434 -U testuser -d testdb
# Password: testpass

# Kill the tunnel when done
pkill -f "5434:postgres:5432"

# Create tunnel to MySQL
ssh -f -N -L 3308:mysql:3306 -p 2222 kno@localhost
mysql -h localhost -P 3308 -u testuser -p testdb
pkill -f "3308:mysql:3306"
```

#### 6. Stop the SSH Environment

```bash
docker-compose -f docker-compose-ssh.yml down

# Or remove volumes (deletes database data)
docker-compose -f docker-compose-ssh.yml down -v
```

### Connection Parameters

#### SSH Bastion Host

| Parameter | Value |
| --------- | ----- |
| SSH Host | localhost |
| SSH Port | 2222 |
| SSH Username | kno |
| SSH Password | password |

#### Databases Behind SSH Tunnel

| Database | Database Host | Database Port | Database Name | Username | Password |
| -------- | ------------- | ------------- | ------------- | -------- | -------- |
| PostgreSQL | postgres | 5432 | testdb | testuser | testpass |
| MySQL | mysql | 3306 | testdb | testuser | testpass |

> **CRITICAL**: When connecting through SSH tunnel, use the **internal hostname** (`postgres` or `mysql`), not `localhost`. These hostnames only work from within the SSH bastion session or through SSH tunnels. The SSH tunnel handles the routing between the internal hostnames and your local ports.

### Database-Specific Guides

#### PostgreSQL via SSH Tunnel

**Connection Settings:**

| Setting | Value |
| ------- | ----- |
| SSH Host | localhost |
| SSH Port | 2222 |
| SSH Username | kno |
| SSH Password | password |
| Database Host | postgres |
| Database Port | 5432 |
| Database Name | testdb |
| Database User | testuser |
| Database Password | testpass |

**Command Line Testing:**

```bash
# FROM YOUR HOST: Start SSH environment
docker-compose -f docker-compose-ssh.yml up -d

# FROM YOUR HOST: Connect to SSH
ssh -p 2222 kno@localhost
# Password: password

# FROM WITHIN SSH SESSION: Connect to PostgreSQL
psql -h postgres -U testuser -d testdb
# Password: testpass

# OR FROM YOUR HOST: Create tunnel and connect from host
ssh -f -N -L 5434:postgres:5432 -p 2222 kno@localhost
psql -h localhost -p 5434 -U testuser -d testdb
pkill -f "5434:postgres:5432"
```

#### MySQL via SSH Tunnel

**Connection Settings:**

| Setting | Value |
| ------- | ----- |
| SSH Host | localhost |
| SSH Port | 2222 |
| SSH Username | kno |
| SSH Password | password |
| Database Host | mysql |
| Database Port | 3306 |
| Database Name | testdb |
| Database User | testuser |
| Database Password | testpass |

**Command Line Testing:**

```bash
# FROM YOUR HOST: Start SSH environment
docker-compose -f docker-compose-ssh.yml up -d

# FROM YOUR HOST: Connect to SSH
ssh -p 2222 kno@localhost

# FROM WITHIN SSH SESSION: Connect to MySQL
mysql -h mysql -u testuser -p testdb
# Password: testpass

# OR FROM YOUR HOST: Create tunnel
ssh -f -N -L 3308:mysql:3306 -p 2222 kno@localhost
mysql -h localhost -P 3308 -u testuser -p testdb
pkill -f "3308:mysql:3306"
```

### SSH Authentication Methods

#### Password Authentication (Recommended for Testing)

```bash
ssh -p 2222 kno@localhost
# Password: password
```

#### Private Key Authentication

```bash
# Key without passphrase
ssh -p 2222 -i ssh-keys/id_rsa_test kno@localhost

# Key with passphrase
ssh -p 2222 -i ssh-keys/testpassphrase kno@localhost
# Passphrase: testpassphrase
```

#### Skip Host Key Checking (For Testing Only)

```bash
ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -p 2222 kno@localhost
```

---

## Testing Integration

### SSH Tunnel Tests

```bash
# Start SSH test environment
docker-compose -f docker-compose-ssh.yml up -d

# Run SSH integration tests
cargo test -p kno-integration-tests integration_ssh -- --ignored

# Cleanup
docker-compose -f docker-compose-ssh.yml down
```

### Direct Access Tests

```bash
# Start required database
./compose.sh postgres up

# Run integration tests
cargo test -p kno-integration-tests integration_postgresql

# Cleanup
./compose.sh postgres down
```

For complete testing documentation, see [tests/README.md](tests/README.md).

---

## Troubleshooting

### Port Conflicts

If ports are already in use, modify the port mappings in the appropriate `docker-compose.yml`:

```yaml
ports:
  - "5433:5432" # Change 5433 to another port if needed
```

### SSH Host Key Verification Failed

If you see `WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED`:

```bash
# Remove the old host key
ssh-keygen -f "/home/$USER/.ssh/known_hosts" -R "[localhost]:2222"

# Try connecting again
ssh -p 2222 kno@localhost
```

### SSH Permission Denied

```bash
# Verify container is running
docker ps --filter name=kno-ssh

# Check if password auth is enabled
docker exec kno-ssh-bastion cat /etc/ssh/sshd_config.d/password-auth.conf
# Should show: PasswordAuthentication yes

# If password auth is missing, rebuild:
docker-compose -f docker-compose-ssh.yml up -d --build --force-recreate ssh-bastion
```

### SSH Connection Refused

```bash
# Check SSH container logs
docker logs kno-ssh-bastion

# Verify SSH is listening
docker exec kno-ssh-bastion netstat -tuln | grep 22
```

### Database Connection Fails

```bash
# Check database logs
docker logs kno-postgres-test
docker logs kno-mysql-test

# Test from SSH bastion
ssh -p 2222 kno@localhost
# Then: psql -h postgres -U testuser -d testdb
```

**Note: If you get "database does not exist" error:**

This can happen if you have an existing Docker volume with old data. Clean up and start fresh:

```bash
# For direct access mode
cd postgres
docker-compose down -v         # Remove volumes
docker-compose up -d             # Start fresh with testdb

# Or use the helper script
./compose.sh postgres clean    # Removes volumes
./compose.sh postgres up       # Starts fresh
```

### Hostname Not Found (could not translate host name)

If you get errors like:
- `could not translate host name "postgres" to address: Name or service not known`
- `Unknown MySQL server host 'mysql' (-2)`

**Problem**: You're trying to connect using Docker internal hostnames from your host machine. These hostnames (`postgres`, `mysql`) only work within the Docker network.

**Solution**: Use one of these approaches:

1. **For Direct Access Mode**: Use `localhost` with the exposed ports
   ```bash
   # PostgreSQL (port 5433)
   psql -h localhost -p 5433 -U testuser -d testdb

   # MySQL (port 3307)
   mysql -h localhost -P 3307 -u testuser -p testdb
   ```

2. **For SSH Tunnel Mode**: First SSH into the bastion, then use internal hostnames
   ```bash
   # Step 1: Connect to SSH bastion from your host
   ssh -p 2222 kno@localhost
   # Password: password

   # Step 2: From within SSH session, use internal hostnames
   psql -h postgres -U testuser -d testdb
   mysql -h mysql -u testuser -p testdb
   ```

3. **Or create SSH tunnels** to forward ports to your host:
   ```bash
   # Create tunnel to PostgreSQL
   ssh -f -N -L 5434:postgres:5432 -p 2222 kno@localhost
   # Then connect: psql -h localhost -p 5434 -U testuser -d testdb
   ```

### Health Checks

```bash
# SSH environment
docker-compose -f docker-compose-ssh.yml ps

# Direct access
./compose.sh postgres status
./compose.sh mysql status
```

---

## Clean Up

Remove all containers and volumes:

```bash
# SSH environment
docker-compose -f docker-compose-ssh.yml down -v

# Direct access databases
./compose.sh postgres clean
./compose.sh mysql clean
./compose.sh sqlite clean
```
