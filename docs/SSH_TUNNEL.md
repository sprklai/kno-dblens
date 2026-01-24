# SSH Tunnel Support

DBLens supports SSH tunneling for secure connections to remote PostgreSQL and MySQL databases. This feature enables you to connect to databases behind firewalls or on remote servers through an encrypted SSH tunnel.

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

1. DBLens establishes an SSH connection to the specified SSH server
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

**Note**: On Unix systems, private key files should have permissions `0600` (read/write for owner only). DBLens will warn if permissions are overly permissive.

## Security Features

- **Credentials Never Serialized**: SSH passwords and passphrases are never written to disk in plain text
- **Zero Memory Retention**: Sensitive data is cleared from memory using the `zeroize` crate
- **Keyring Storage**: SSH credentials can be stored securely in the OS keyring
- **Permission Validation**: Private key file permissions are validated on Unix systems
- **No Credential Logging**: Credentials are never included in logs or error messages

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

### Database Connection Fails Through Tunnel

1. **Test SSH connection first**: Use the "Test SSH Connection" button
2. **Verify database host**: Ensure the database hostname is reachable from the SSH server
3. **Check database credentials**: Verify database username and password
4. **Check database port**: Ensure the database port is correct (default: 5432 for PostgreSQL, 3306 for MySQL)

### Port Already in Use

If you see an error about a port being in use:

- DBLens automatically assigns available ports
- If you specified a custom local port, try leaving it blank for auto-assignment
- Check if another application is using the port

### Private Key Issues

1. **Permissions Warning**: On Unix, ensure your key has permissions `0600`:
   ```bash
   chmod 0600 ~/.ssh/id_rsa
   ```
2. **Encrypted Keys**: If your key is encrypted, provide the passphrase
3. **Key Format**: DBLens supports standard OpenSSH private key formats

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

DBLens uses the `ssh2` crate (libssh2 bindings) for SSH functionality:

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
