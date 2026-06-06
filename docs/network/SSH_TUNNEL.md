# SSH Tunnel Support

Kno supports SSH tunneling for secure connections to remote PostgreSQL and MySQL databases. This feature enables you to connect to databases behind firewalls or on remote servers through an encrypted SSH tunnel.

## Features

- **Password Authentication**: Authenticate using SSH username and password
- **Private Key Authentication**: Use SSH private keys (with optional passphrase)
- **Automatic Port Management**: Automatically assigns local ports for tunnel binding
- **Multi-Database Support**: Works with both PostgreSQL and MySQL
- **Secure Credential Storage**: SSH credentials stored securely in OS keyring

## How SSH Tunneling Works

When you configure an SSH tunnel for a database connection:

```
Your Application → SSH Server → Database Server
                  (Tunnel)       (Port 3306/5432)
```

1. Kno establishes an SSH connection to the specified SSH server
2. A local port is opened on your machine (automatically assigned)
3. The SSH server forwards connections from the local port to the remote database
4. Your database connection goes through the encrypted SSH tunnel

## Connection Configuration

### PostgreSQL with SSH Tunnel

```typescript
{
  databaseType: "PostgreSQL",
  host: "postgres.example.com",  // Remote database host
  port: 5432,                      // Remote database port
  database: "mydb",
  username: "dbuser",
  password: "dbpass",
  sshTunnel: {
    host: "ssh.example.com",      // SSH server host
    port: 22,                      // SSH server port (default: 22)
    username: "sshuser",
    auth: {
      type: "Password",
      password: "sshpass"
    }
  }
}
```

### MySQL with SSH Tunnel

```typescript
{
  databaseType: "MySQL",
  host: "mysql.example.com",      // Remote database host
  port: 3306,                      // Remote database port
  database: "mydb",
  username: "dbuser",
  password: "dbpass",
  sshTunnel: {
    host: "ssh.example.com",      // SSH server host
    port: 22,                      // SSH server port (default: 22)
    username: "sshuser",
    auth: {
      type: "PrivateKey",
      keyPath: "/path/to/private/key",
      passphrase: "keypassphrase"  // Optional
    }
  }
}
```

## Authentication Methods

### Password Authentication

Uses SSH username and password for authentication:

```typescript
{
  auth: {
    type: "Password",
    password: "your-ssh-password"
  }
}
```

### Private Key Authentication

Uses an SSH private key file. The key path is the path to the private key file on your local machine.

```typescript
{
  auth: {
    type: "PrivateKey",
    keyPath: "/home/user/.ssh/id_rsa",
    passphrase: "optional-passphrase"  // Only if key is encrypted
  }
}
```

**Note**: On Unix systems, private key files should have permissions `0600` (read/write for owner only). Kno will warn if permissions are overly permissive.

## Security Features

- **Credentials Never Serialized**: SSH passwords and passphrases are never written to disk in plain text
- **Zero Memory Retention**: Sensitive data is cleared from memory using the `zeroize` crate
- **OS Keyring Storage**: SSH credentials are automatically stored in the OS keyring
  - **macOS**: Credentials stored in Keychain
  - **Windows**: Credentials stored in Credential Manager
  - **Linux**: Credentials stored in Secret Service (gnome-keyring, kwallet)
- **Automatic Credential Lifecycle**:
  - SSH credentials saved to keyring when workspace is created
  - SSH credentials loaded from keyring when workspace is opened
  - SSH credentials deleted from keyring when workspace is deleted
  - SSH credentials updated in keyring when workspace connection is modified
- **Permission Validation**: Private key file permissions are validated on Unix systems
- **No Credential Logging**: Credentials are never included in logs or error messages

## Keyring Integration Details

Kno's SSH keyring integration is fully implemented, providing secure credential management throughout the workspace lifecycle:

### Credential Types

The application stores two types of SSH credentials in the OS keyring:

| Type            | Keyring Service                      | Description                               |
| --------------- | ------------------------------------ | ----------------------------------------- |
| `SshPassword`   | `com.kno.credentials.ssh-password`   | SSH password for password authentication  |
| `SshPassphrase` | `com.kno.credentials.ssh-passphrase` | Private key passphrase for encrypted keys |

### Credential Storage Flow

```
┌─────────────────┐
│ Create Workspace│ ──► save_ssh_credentials_for_workspace() ──► CredentialStore
└─────────────────┘              (SSH password/passphrase)          └───────┬──────┘
                                                                           │
                                                                        ▼
                                                                  OS Keyring
                                                            (macOS/Windows/Linux)

┌─────────────────┐
│  Load Workspace │ ──► load_credentials_for_workspace() ──► CredentialStore
└─────────────────┘              (retrieve password/passphrase)      └───────┬──────┘
                                                                           │
                                                                        ▼
                                                                  SSH Auth
                                                                  (connection)

┌─────────────────┐
│ Delete Workspace│ ──► delete_workspace() ──► CredentialStore (delete)
└─────────────────┘              (cleanup credentials)            └───────┬──────┘
                                                                           │
                                                                        ▼
                                                                  Removed from
                                                                  Keyring
```

### Implementation Files

| File                                         | Description                                               |
| -------------------------------------------- | --------------------------------------------------------- |
| `src-tauri/src/services/credential_store.rs` | `CredentialStore` with SSH credential methods             |
| `src-tauri/src/services/workspace.rs`        | Workspace manager with keyring integration                |
| `src-tauri/src/commands/workspace.rs`        | Tauri commands for SSH credential management              |
| `src-tauri/src/database/ssh.rs`              | SSH tunnel configuration with skip-serialized credentials |

### Keyring Commands

The following Tauri commands are available for SSH credential management:

- `save_ssh_credentials_command` - Save SSH credentials to keyring
- `get_ssh_credentials_command` - Check if SSH credentials exist
- `get_ssh_password_command` - Retrieve SSH password from keyring
- `get_ssh_passphrase_command` - Retrieve SSH passphrase from keyring
- `delete_ssh_credentials_command` - Delete SSH credentials from keyring

## Using SSH Tunneling in the UI

1. Open the Connection Dialog
2. Select PostgreSQL or MySQL as the database type
3. Fill in the database connection details (host, port, database name, username, password)
4. Enable "Connect via SSH Tunnel"
5. Configure SSH settings:
   - **SSH Host**: The SSH server hostname or IP address
   - **SSH Port**: The SSH server port (default: 22)
   - **SSH Username**: Your SSH username
   - **Authentication Method**: Choose Password or Private Key
   - **Password**: Your SSH password (if using password authentication)
   - **Private Key Path**: Path to your SSH private key file (if using key authentication)
   - **Passphrase**: Passphrase for encrypted private keys (optional)
6. Click "Test SSH Connection" to verify SSH connectivity before creating the workspace
7. Click "Connect" to create the workspace

## Troubleshooting

### SSH Connection Fails

1. **Verify SSH server is accessible**: Try connecting manually: `ssh user@host`
2. **Check credentials**: Verify username and password/key are correct
3. **Check network**: Ensure firewall allows SSH connections (port 22)
4. **Check private key**: Ensure private key file exists and has correct permissions
5. **Test authentication separately**:

   ```bash
   # Test password auth
   ssh -p 2222 kno@localhost

   # Test private key auth (no passphrase)
   ssh -p 2222 -i ~/.ssh/id_rsa user@host

   # Test private key auth (with passphrase)
   ssh -p 2222 -i ~/.ssh/id_rsa user@host
   # Enter passphrase when prompted
   ```

### Private Key Setup

#### Generate a New SSH Key Pair

```bash
# Generate RSA key (recommended for compatibility)
ssh-keygen -t rsa -b 4096 -f ~/.ssh/id_rsa -C "your-email@example.com"

# Generate ED25519 key (modern, secure, faster)
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -C "your-email@example.com"

# Generate key with passphrase
ssh-keygen -t rsa -b 4096 -f ~/.ssh/id_rsa -N "your-passphrase"
```

#### Copy Public Key to SSH Server

```bash
# Copy public key to server (requires password initially)
ssh-copy-id -i ~/.ssh/id_rsa.pub user@host

# Or manually
cat ~/.ssh/id_rsa.pub | ssh user@host "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
```

#### Test Private Key Authentication

```bash
# Test without Kno (verify key works)
ssh -i ~/.ssh/id_rsa user@host

# Test with passphrase
ssh -i ~/.ssh/id_rsa user@host
# Enter passphrase when prompted

# Add key to SSH agent (avoids repeated passphrase entry)
ssh-add ~/.ssh/id_rsa
# Enter passphrase once
```

### Private Key Issues

#### Permission Errors

SSH requires strict permissions on private key files:

```bash
# Correct permissions for private key
chmod 600 ~/.ssh/id_rsa
chmod 600 ~/.ssh/id_ed25519

# Correct permissions for .ssh directory
chmod 700 ~/.ssh

# Correct permissions for authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

**Error Message**: `WARNING: UNPROTECTED PRIVATE KEY FILE!`

**Solution**: Fix permissions as shown above.

#### Encrypted Private Keys

If your private key is encrypted (has a passphrase):

1. **Provide the passphrase** in Kno's connection dialog
2. **Or decrypt the key** (not recommended for production):
   ```bash
   # Decrypt key in-place (MAKE BACKUP FIRST!)
   cp ~/.ssh/id_rsa ~/.ssh/id_rsa.backup
   openssl rsa -in ~/.ssh/id_rsa -out ~/.ssh/id_rsa.decrypted
   mv ~/.ssh/id_rsa.decrypted ~/.ssh/id_rsa
   chmod 600 ~/.ssh/id_rsa
   ```

#### Key Format Compatibility

Kno supports standard OpenSSH key formats:

- **RSA keys** (`ssh-rsa`) - Widely compatible
- **ED25519 keys** (`ssh-ed25519`) - Modern, secure
- **ECDSA keys** (`ecdsa-sha2-nistp256`, etc.) - Less common
- **OpenSSH format** - Default for modern OpenSSH
- **PEM format** - Older format, still supported

**Unsupported formats**:

- PuTTY PPK files (convert with `puttygen`)
- SSH.com keys

### MySQL SSL/TLS Issues

When connecting to MySQL through SSH tunnel, you may encounter SSL errors:

#### Error: Certificate verification failure

```bash
ERROR 2026 (HY000): TLS/SSL error: Certificate verification failure
```

**Solution**: Disable SSL verification in Kno connection settings (set "Use SSL" to false)

#### Error: Unknown SSL parameter

If you see errors about `ssl-mode` or similar:

**Problem**: Incorrect SSL parameter format for `mysql_async` crate

**Solution**: Ensure Kno is using the correct parameter (`require_ssl=true` for SSL, omit parameter for no SSL)

See [MySQL SSL Fix Documentation](../database/MySQL-SSL-Fix.md) for details.

### Database Connection Fails Through Tunnel

1. **Test SSH connection first**: Use the "Test SSH Connection" button
2. **Verify database host**: Ensure the database hostname is reachable from the SSH server
3. **Check database credentials**: Verify database username and password
4. **Check database port**: Ensure the database port is correct (default: 5432 for PostgreSQL, 3306 for MySQL)

### Port Already in Use

If you see an error about a port being in use:

- Kno automatically assigns available ports
- If you specified a custom local port, try leaving it blank for auto-assignment
- Check if another application is using the port

### Private Key Issues

1. **Permissions Warning**: On Unix, ensure your key has permissions `0600`:
   ```bash
   chmod 0600 ~/.ssh/id_rsa
   ```
2. **Encrypted Keys**: If your key is encrypted, provide the passphrase
3. **Key Format**: Kno supports standard OpenSSH private key formats

## Examples

### Connect to PostgreSQL via SSH Bastion

```typescript
// Database behind a bastion host
const config = {
  databaseType: "PostgreSQL",
  host: "postgres.internal", // Internal hostname
  port: 5432,
  database: "production",
  username: "postgres",
  password: "db-password",
  sshTunnel: {
    host: "bastion.company.com",
    port: 22,
    username: "deploy-user",
    auth: {
      type: "Password",
      password: "bastion-password",
    },
  },
};
```

### Connect to MySQL using SSH Key

```typescript
// Using SSH key authentication
const config = {
  databaseType: "MySQL",
  host: "mysql.example.com",
  port: 3306,
  database: "mydb",
  username: "dbuser",
  password: "db-password",
  sshTunnel: {
    host: "ssh.example.com",
    port: 22,
    username: "ssh-user",
    auth: {
      type: "PrivateKey",
      keyPath: "/home/user/.ssh/id_rsa",
      passphrase: "my-key-passphrase",
    },
  },
};
```

## Technical Details

### SSH Library

Kno uses the `ssh2` crate (libssh2 bindings) for SSH functionality:

- Battle-tested C library with years of security audits
- Synchronous API for easier integration
- Excellent authentication support
- Production-proven with active maintenance

### Tunnel Implementation

- Each SSH tunnel runs in its own thread
- Thread-safe shutdown signaling using atomic flags
- Proper cleanup on disconnect
- Non-blocking local listener for accepting connections

### Connection Flow

1. User configures database connection with SSH tunnel
2. `SshTunnelService::establish_tunnel()` is called
3. SSH connection is established and authenticated
4. Local TCP listener is bound to an available port
5. Tunnel thread spawns to handle incoming connections
6. Database connects to `localhost:tunnel_port`
7. All traffic is forwarded through the SSH tunnel

## Future Enhancements

Planned improvements to SSH tunneling:

- [ ] SSH host key verification
- [ ] known_hosts file management
- [ ] Certificate-based authentication
- [ ] SSH agent support
- [ ] Connection keepalive settings
- [ ] Custom local port specification
