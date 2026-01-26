# MySQL SSH Tunnel Fix - Complete Summary

## Problem Report

User reported MySQL connection failure through SSH tunnel:

```
Failed to connect: Provider error: Failed to get test connection:
Error occurred while creating a new object: error communicating with the server
Connection details: 127.0.0.1:34491/testdb (user: testuser)
```

## Investigation Process

### Step 1: Verify SSH Tunnel Works

SSH tunnel was established successfully (got port 34491).

### Step 2: Verify MySQL Access from SSH Bastion

```bash
docker exec kno-ssh-bastion sh -c 'mysql -h mysql -utestuser -ptestpass testdb -e "SELECT 1"'
# Output: ERROR 2026 (HY000): TLS/SSL error: Certificate verification failure
```

**Root Cause Identified**: MySQL client was trying to use SSL by default and failing on certificate verification.

### Step 3: Test with SSL Disabled

```bash
docker exec kno-ssh-bastion sh -c 'mysql -h mysql -utestuser -ptestpass testdb --skip-ssl -e "SELECT 1"'
# Output: 1
```

**Confirmed**: MySQL works when SSL is disabled.

### Step 4: Identify Code Issue

The MySQL provider was using incorrect SSL parameters:

- **Incorrect**: `?ssl_mode=DISABLED` / `?ssl_mode=REQUIRED`
- **Correct**: `?require_ssl=true` (or omit for disabled)

The `mysql_async` Rust crate uses `require_ssl` as the URL parameter, not `ssl_mode`.

## Solution Implemented

### Code Changes

**File**: `src-tauri/src/database/providers/mysql.rs` (lines 101-108)

```rust
// BEFORE (Incorrect)
if mysql_config.use_ssl {
    log::info!("Using TLS/SSL for connection");
    url.push_str("?ssl_mode=REQUIRED");
} else {
    log::info!("Using non-TLS connection");
    url.push_str("?ssl_mode=DISABLED");
}

// AFTER (Correct)
if mysql_config.use_ssl {
    log::info!("Using TLS/SSL for connection");
    url.push_str("?require_ssl=true");
} else {
    log::info!("Using non-TLS connection");
    // Don't add require_ssl parameter (defaults to false)
}
```

### Documentation Updates

1. **Created**: `docs/database/MySQL-SSL-Fix.md` - Detailed fix documentation
2. **Updated**: `docs/network/SSH_TUNNEL.md` - Added comprehensive troubleshooting including:
   - Private key setup instructions
   - SSH key generation
   - Permission troubleshooting
   - Encrypted key handling
   - MySQL SSL error resolution
   - Key format compatibility

## Testing Instructions

### Manual Testing

```bash
# 1. Start SSH test environment
cd dockertests
docker-compose -f docker-compose-ssh.yml up -d

# 2. Verify containers are running
docker-compose -f docker-compose-ssh.yml ps

# 3. Test MySQL from SSH bastion
docker exec kno-ssh-bastion sh -c 'mysql -h mysql -utestuser -ptestpass testdb --skip-ssl -e "SELECT 1"'
# Expected output: 1

# 4. Test with Kno application
# - Open connection dialog
# - Select MySQL
# - Enable SSH tunnel
# - Use connection details from dockertests/README.md
# - Test connection (should succeed)
```

### Connection Details (from dockertests/README.md)

**SSH Bastion:**

- Host: localhost
- Port: 2222
- Username: kno
- Password: password

**MySQL Database:**

- Host: mysql (internal hostname)
- Port: 3306
- Database: testdb
- Username: testuser
- Password: testpass
- SSL: Disabled (uncheck "Use SSL")

## Private Key Authentication

The system supports both password and private key authentication for SSH:

### Password Authentication (Simple)

```typescript
{
  sshTunnel: {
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

### Private Key Authentication (More Secure)

```typescript
{
  sshTunnel: {
    host: "localhost",
    port: 2222,
    username: "kno",
    auth: {
      type: "PrivateKey",
      keyPath: "/home/user/.ssh/id_rsa",
      passphrase: "optional-passphrase"  // Only if key is encrypted
    }
  }
}
```

### Generate SSH Keys for Testing

```bash
# Generate test key without passphrase
ssh-keygen -t rsa -b 4096 -f ~/.ssh/id_rsa_test -N ""

# Copy public key to SSH bastion
docker cp ~/.ssh/id_rsa_test.pub kno-ssh-bastion:/tmp/
docker exec kno-ssh-bastion sh -c 'cat /tmp/id_rsa_test.pub >> /home/kno/.ssh/authorized_keys'

# Test key authentication
ssh -p 2222 -i ~/.ssh/id_rsa_test kno@localhost
```

## References

- [mysql_async crate documentation](https://docs.rs/mysql_async)
- [SSH Tunnel Documentation](docs/network/SSH_TUNNEL.md)
- [Docker Test Environments README](dockertests/README.md)
- [Stack Overflow: Unknown URL parameter ssl-mode](https://stackoverflow.com/questions/74627078/error-urlerror-unknown-url-parameter-ssl-mode-rust-mysql)

## Sources

- [mysql_async - Rust](https://docs.rs/mysql_async)
- [How can I create a MariaDB TLS connection with `mysql-async`](https://stackoverflow.com/questions/78092767/how-can-i-create-a-mariadb-tls-connection-with-mysql-async)
- [UrlError { Unknown URL parameter `ssl-mode' } Rust MySQL](https://stackoverflow.com/questions/74627078/error-urlerror-unknown-url-parameter-ssl-mode-rust-mysql)
