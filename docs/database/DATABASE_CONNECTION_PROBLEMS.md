# Database Connection Problems and Solutions

This document covers common problems encountered when connecting to databases and their solutions.

**Table of Contents**

- [Overview](#overview)
- [Connection Issues](#connection-issues)
- [Authentication Problems](#authentication-problems)
- [Network and Firewall Issues](#network-and-firewall-issues)
- [SSL/TLS Problems](#ssltls-problems)
- [SSH Tunnel Issues](#ssh-tunnel-issues)
- [Database-Specific Issues](#database-specific-issues)
- [Giant Database Issues](#giant-database-issues)
- [Troubleshooting Checklist](#troubleshooting-checklist)

---

## Overview

Database connection problems fall into these categories:

| Category           | Common Issues                                  | Difficulty  |
| ------------------ | ---------------------------------------------- | ----------- |
| **Connection**     | Host not found, port closed, timeout           | Easy-Medium |
| **Authentication** | Wrong password, user doesn't exist             | Easy        |
| **Network**        | Firewall, VPN, DNS                             | Medium      |
| **SSL/TLS**        | Certificate errors, protocol mismatch          | Medium      |
| **SSH Tunnel**     | Auth failure, port conflict                    | Medium-Hard |
| **Database**       | Wrong database, permissions, connection limits | Easy-Medium |

---

## Connection Issues

### "Connection Refused"

**Symptoms:**

- Error: `Connection refused`
- Error: `could not connect to server`
- Immediate failure (no timeout)

**Causes:**

1. Database not running
2. Wrong port
3. Firewall blocking connection
4. Host not accessible

**Solutions:**

```bash
# 1. Check if database is running
# PostgreSQL
ps aux | grep postgres
pg_isready -h localhost -p 5432

# MySQL
ps aux | grep mysql
mysqladmin -h localhost -p 3306 ping

# 2. Check if port is listening
netstat -tuln | grep 5432  # PostgreSQL
netstat -tuln | grep 3306  # MySQL

# 3. Test with telnet/nc
telnet localhost 5432
nc -zv localhost 5432

# 4. Check firewall
sudo ufw status
sudo iptables -L -n | grep 5432
```

**Fix:**

```bash
# Start database
sudo systemctl start postgresql
sudo systemctl start mysql

# Or for Docker
docker-compose up -d
```

---

### "Connection Timed Out"

**Symptoms:**

- Error: `timeout expired`
- Error: `Operation timed out`
- Long wait before failure

**Causes:**

1. Network latency
2. Firewall dropping packets
3. Wrong hostname
4. Database overloaded

**Solutions:**

```bash
# 1. Test network connectivity
ping db.example.com

# 2. Test DNS resolution
nslookup db.example.com
dig db.example.com

# 3. Check routing
traceroute db.example.com

# 4. Test with verbose connection
psql -h db.example.com -p 5432 -v -U user -d mydb
```

**Fix:**

- Use IP address instead of hostname (DNS issue)
- Check VPN connection (if required)
- Verify network routing
- Increase timeout in connection settings

---

### "Host Not Found"

**Symptoms:**

- Error: `could not translate host name`
- Error: `Name or service not known`
- Error: `Unknown host`

**Causes:**

1. Typo in hostname
2. DNS not resolving
3. Wrong DNS server
4. Using Docker internal hostname from host machine

**Solutions:**

```bash
# 1. Check hostname spelling
# Common mistakes: db.example.com vs db.example.com
# Extra spaces, wrong case

# 2. Test DNS resolution
nslookup db.example.com
host db.example.com
dig db.example.com

# 3. Check /etc/hosts
cat /etc/hosts | grep db.example.com

# 4. Try IP address directly
psql -h 192.168.1.100 -p 5432 -U user -d mydb
```

**Docker Internal Hostname Issue:**

If using Docker and getting `postgres` or `mysql` hostname errors:

```bash
# Problem: Trying to connect from host machine
# These hostnames only work INSIDE Docker network

# Solution 1: Use localhost with exposed port
psql -h localhost -p 5433 -U user -d mydb  # Note: 5433, not 5432

# Solution 2: SSH into Docker container first
docker exec -it kno-postgres bash
psql -h postgres -U user -d mydb  # Now 'postgres' works

# Solution 3: Create SSH tunnel
ssh -L 5434:postgres:5432 user@bastion
psql -h localhost -p 5434 -U user -d mydb
```

---

## Authentication Problems

### "Password Authentication Failed"

**Symptoms:**

- Error: `password authentication failed`
- Error: `Access denied for user`
- Immediate rejection after credentials sent

**Causes:**

1. Wrong password
2. Wrong username
3. User doesn't exist
4. Wrong authentication method

**Solutions:**

```bash
# 1. Verify credentials
# Check username/password from database provider

# 2. Test with command line tools
psql -h localhost -p 5432 -U testuser -d testdb
# Enter password when prompted

mysql -h localhost -P 3306 -u testuser -p testdb
# Enter password when prompted

# 3. Check if user exists
# PostgreSQL
psql -U postgres -c "SELECT usename FROM pg_user;"

# MySQL
mysql -u root -e "SELECT user FROM mysql.user;"

# 4. Reset password if needed
# PostgreSQL
psql -U postgres -c "ALTER USER testuser WITH PASSWORD 'newpass';"

# MySQL
mysql -u root -e "ALTER USER 'testuser'@'localhost' IDENTIFIED BY 'newpass';"
```

**Common Mistakes:**

- Special characters in password (require proper escaping)
- Case-sensitive usernames (MySQL)
- Empty passwords (some databases disallow)
- Passwords stored in keyring vs manually entered

---

### "User Does Not Exist"

**Symptoms:**

- Error: `role "testuser" does not exist` (PostgreSQL)
- Error: `Access denied for user 'testuser'` (MySQL)

**Solutions:**

```bash
# Create user in PostgreSQL
psql -U postgres -c "CREATE USER testuser WITH PASSWORD 'testpass';"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE testdb TO testuser;"

# Create user in MySQL
mysql -u root -e "CREATE USER 'testuser'@'localhost' IDENTIFIED BY 'testpass';"
mysql -u root -e "GRANT ALL PRIVILEGES ON testdb.* TO 'testuser'@'localhost';"
```

---

### "Permission Denied for Database"

**Symptoms:**

- Error: `permission denied for database`
- Error: `access denied for database`

**Solutions:**

```bash
# Grant permissions in PostgreSQL
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE testdb TO testuser;"
psql -U postgres -d testdb -c "GRANT ALL ON SCHEMA public TO testuser;"
psql -U postgres -d testdb -c "GRANT ALL ON ALL TABLES IN SCHEMA public TO testuser;"

# Grant permissions in MySQL
mysql -u root -e "GRANT ALL PRIVILEGES ON testdb.* TO 'testuser'@'localhost';"
mysql -u root -e "FLUSH PRIVILEGES;"
```

---

## Network and Firewall Issues

### "Port Closed"

**Symptoms:**

- Error: `Connection refused`
- `telnet` connection fails
- `nc` reports port closed

**Solutions:**

```bash
# 1. Check if port is listening
netstat -tuln | grep 5432
ss -tuln | grep 5432

# 2. Check if database is bound to correct interface
# PostgreSQL: Check listen_addresses in postgresql.conf
# Should be 'listen_addresses = '*' for remote connections

# MySQL: Check bind-address in my.cnf
# Should be 'bind-address = 0.0.0.0' for remote connections

# 3. Check firewall
sudo ufw status
sudo iptables -L -n

# 4. Allow port through firewall
# UFW
sudo ufw allow 5432/tcp
sudo ufw allow 3306/tcp

# iptables
sudo iptables -A INPUT -p tcp --dport 5432 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 3306 -j ACCEPT

# 5. For Docker, check port mapping
docker ps
docker port kno-postgres-test
```

---

### "Connection from Host Not Allowed"

**Symptoms:**

- Error: `no pg_hba.conf entry for host`
- Error: `Host is not allowed to connect`

**PostgreSQL Solution:**

```bash
# Edit pg_hba.conf to allow connections
# Location: /etc/postgresql/*/main/pg_hba.conf

# Add line for specific host:
host    all             all             192.168.1.0/24          md5

# Or allow all (not recommended for production):
host    all             all             0.0.0.0/0               md5

# Reload PostgreSQL
sudo systemctl reload postgresql
```

**MySQL Solution:**

```bash
# Check user host restriction
mysql -u root -e "SELECT host, user FROM mysql.user;"

# Create user for specific host
mysql -u root -e "CREATE USER 'testuser'@'%' IDENTIFIED BY 'testpass';"
mysql -u root -e "GRANT ALL PRIVILEGES ON testdb.* TO 'testuser'@'%';"

# Or allow from specific subnet
mysql -u root -e "CREATE USER 'testuser'@'192.168.1.%' IDENTIFIED BY 'testpass';"
```

---

## SSL/TLS Problems

### "SSL Certificate Verification Failed"

**Symptoms:**

- Error: `certificate verification failed`
- Error: `SSL error: certificate verify failed`
- Connection fails when SSL enabled

**Causes:**

1. Self-signed certificate
2. Certificate expired
3. Certificate hostname mismatch
4. CA certificate not trusted

**Solutions:**

**Development:**

```typescript
// Disable SSL verification (development only)
{
  type: "PostgreSQL",
  host: "localhost",
  port: 5432,
  database: "mydb",
  username: "user",
  password: "pass",
  use_ssl: false  // Disable SSL
}
```

**Production:**

```bash
# 1. Check certificate
openssl s_client -connect db.example.com:5432 -showcerts

# 2. Add CA certificate to trusted store
# For PostgreSQL
export PGSSLROOTCERT=/path/to/ca-cert.pem

# For MySQL
export SSL_CA=/path/to/ca-cert.pem

# 3. Specify certificate in connection string
# PostgreSQL
postgresql://user@host:5432/db?sslmode=require&sslrootcert=/path/to/ca.pem

# MySQL
mysql://user@host:3306/db?ssl-mode=required&ssl-ca=/path/to/ca.pem
```

---

### "SSL Not Supported"

**Symptoms:**

- Error: `server does not support SSL`
- Error: `SSL connection is not supported`

**Solution:**

```typescript
// Disable SSL for databases that don't support it
{
  type: "MySQL",
  host: "localhost",
  port: 3306,
  database: "mydb",
  username: "root",
  password: "pass",
  use_ssl: false  // Disable SSL
}
```

---

### "SSL Parameter Error" (MySQL)

**Symptoms:**

- Error: `unknown SSL parameter`
- Error: `invalid ssl-mode parameter`

**Cause:**
Wrong SSL parameter format for MySQL client library

**Solution:**

```rust
// Kno internally handles this correctly
// Ensure use_ssl flag is used, not raw URL parameters

// Correct (in Kno):
let use_ssl = true;

// Incorrect:
// Adding "?ssl-mode=required" to URL manually
```

See [MySQL SSL Fix Documentation](./MySQL-SSL-Fix.md) for details.

---

## SSH Tunnel Issues

### "SSH Permission Denied"

**Symptoms:**

- Error: `Permission denied, please try again`
- Error: `Authentication failed`

**Solutions:**

```bash
# 1. Test SSH connection manually
ssh -p 2222 user@host

# 2. Verify credentials
# Check username and password

# 3. Test private key authentication
ssh -p 2222 -i ~/.ssh/id_rsa user@host

# 4. Check private key permissions
chmod 600 ~/.ssh/id_rsa
chmod 700 ~/.ssh

# 5. Debug SSH connection
ssh -v -p 2222 user@host
```

---

### "Private Key Permission Error"

**Symptoms:**

- Error: `WARNING: UNPROTECTED PRIVATE KEY FILE!`
- Error: `bad permissions`

**Solution:**

```bash
# Fix private key permissions
chmod 600 ~/.ssh/id_rsa
chmod 600 ~/.ssh/id_ed25519

# Fix .ssh directory
chmod 700 ~/.ssh

# Verify
ls -la ~/.ssh/
```

---

### "SSH Host Key Verification Failed"

**Symptoms:**

- Error: `WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED`
- Error: `Host key verification failed`

**Solutions:**

```bash
# 1. Remove old host key
ssh-keygen -f ~/.ssh/known_hosts -R "[localhost]:2222"

# 2. Or skip host key verification (testing only)
ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -p 2222 user@localhost

# 3. Accept new key
ssh -p 2222 user@localhost
# Type 'yes' when prompted
```

---

### "SSH Tunnel Port Already in Use"

**Symptoms:**

- Error: `Address already in use`
- Error: `Port already in use`

**Solutions:**

```bash
# 1. Find process using port
lsof -i :5433
netstat -tuln | grep 5433

# 2. Kill process
kill -9 <PID>

# 3. Let Kno auto-assign port
// Don't specify local port in SSH config
// Kno will automatically assign available port
```

---

## Database-Specific Issues

### PostgreSQL: "Database Does Not Exist"

**Symptoms:**

- Error: `database "testdb" does not exist`

**Solution:**

```bash
# Create database
psql -U postgres -c "CREATE DATABASE testdb OWNER testuser;"

# List databases
psql -U postgres -l
```

---

### PostgreSQL: "Schema Does Not Exist"

**Symptoms:**

- Error: `schema "public" does not exist`

**Solution:**

```bash
# Create schema
psql -U postgres -d testdb -c "CREATE SCHEMA public;"

# Grant permissions
psql -U postgres -d testdb -c "GRANT ALL ON SCHEMA public TO testuser;"
```

---

### MySQL: "Unknown Database"

**Symptoms:**

- Error: `Unknown database 'testdb'`

**Solution:**

```bash
# Create database
mysql -u root -e "CREATE DATABASE testdb;"

# List databases
mysql -u root -e "SHOW DATABASES;"
```

---

### MySQL: "Client Does Not Support Authentication"

**Symptoms:**

- Error: `Client does not support authentication protocol`

**Cause:**
MySQL 8 uses `caching_sha2_password` which some clients don't support

**Solution:**

```bash
# Change user to use mysql_native_password
mysql -u root -e "ALTER USER 'testuser'@'localhost' IDENTIFIED WITH mysql_native_password BY 'testpass';"
mysql -u root -e "FLUSH PRIVILEGES;"
```

---

## Giant Database Issues

### "Connection Pool Exhausted"

**Symptoms:**

- Error: `sorry, too many clients already`
- Error: `connection pool exhausted`
- Slow connection times

**Solutions:**

```typescript
// 1. Increase connection pool size
// PostgreSQL: Edit postgresql.conf
max_connections = 100  # Default is often lower

// MySQL: Edit my.cnf
max_connections = 100  # Default is 151

// 2. Use connection pooling in Kno
// Kno automatically pools connections
// Ensure disconnect when done

// 3. For read-only operations, consider read replicas
```

---

### "Schema Introspection Too Slow"

**Symptoms:**

- Long wait times for schema loading
- Timeout errors
- Application freeze

**Solutions:**

```typescript
// 1. Use read-only connection
{
  type: "PostgreSQL",
  // ... other config
  read_only: true  // Reduces lock contention
}

// 2. Filter out large/system tables
// Kno automatically filters:
// - pg_catalog, information_schema (PostgreSQL)
// - mysql, information_schema, performance_schema (MySQL)

// 3. Load schema progressively
// Kno loads tables first, then details on demand

// 4. Use database statistics (not COUNT(*))
// Kno uses pg_class estimates for PostgreSQL
// This is instant but may be slightly inaccurate
```

---

### "Query Timeout on Large Tables"

**Symptoms:**

- Queries taking forever
- Timeout errors
- Application hangs

**Solutions:**

```sql
-- 1. Use LIMIT for sampling
SELECT * FROM large_table LIMIT 1000;

-- 2. Use EXISTS instead of COUNT(*)
SELECT EXISTS(SELECT 1 FROM large_table WHERE condition);

-- 3. Add appropriate indexes
CREATE INDEX idx_column ON large_table(column);

-- 4. Use database statistics
-- PostgreSQL
SELECT reltuples::bigint AS row_count
FROM pg_class
WHERE relname = 'large_table';

-- MySQL
SELECT TABLE_ROWS
FROM information_schema.TABLES
WHERE TABLE_NAME = 'large_table';
```

---

### "Out of Memory"

**Symptoms:**

- Application crash
- System slowdown
- Memory usage spikes

**Solutions:**

```typescript
// 1. Limit data loaded
// Kno uses pagination by default

// 2. Use sampling for statistics
// Instead of full column scan
SELECT * FROM large_table TABLESAMPLE SYSTEM(1);  -- 1% sample

// 3. Process in batches
// Kno processes tables one at a time
```

---

## Troubleshooting Checklist

### Quick Diagnosis

```bash
# 1. Can you reach the host?
ping db.example.com

# 2. Is the port open?
nc -zv db.example.com 5432

# 3. Can you authenticate?
psql -h db.example.com -p 5432 -U testuser -d testdb

# 4. Does the user have permissions?
psql -h db.example.com -p 5432 -U testuser -d testdb -c "\dt"

# 5. Check database logs
# PostgreSQL
tail -f /var/log/postgresql/postgresql-*.log

# MySQL
tail -f /var/log/mysql/error.log
```

### Connection Test Flow

```
1. Network connectivity
   └─ ping, traceroute

2. Port accessibility
   └─ nc, telnet

3. Database running
   └─ ps aux, systemctl status

4. Authentication
   └─ psql, mysql client

5. Permissions
   └─ Check grants, privileges

6. Database exists
   └─ List databases

7. Schema accessible
   └─ List tables, \dt
```

### Kno-Specific Debugging

```bash
# Run Kno with debug logging
RUST_LOG=debug pnpm run tauri dev

# Check connection logs
# Look for lines like:
# - "PostgreSQL connection attempt:"
# - "Effective connection parameters:"
# - "Connection pool created successfully"
```

---

## See Also

- [Database Connection Methods](./DATABASE_CONNECTION_METHODS.md) - Connection methods reference
- [Testing Database Connections](./TESTING_DATABASE_CONNECTIONS.md) - Testing procedures
- [SSH Tunnel Support](../network/SSH_TUNNEL.md) - SSH tunnel documentation
- [Giant Database Handling](./GIANT_DATABASE_HANDLING.md) - Large database strategies
