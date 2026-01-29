# Database Connection Methods

This document covers all supported database connection methods in Kno, including local, Docker-based, and remote connections.

**Table of Contents**

- [Overview](#overview)
- [Database-Agnostic Architecture](#database-agnostic-architecture) ⭐ NEW
- [Connection Types](#connection-types)
- [Connection String Formats](#connection-string-formats)
- [Database-Specific Connection Methods](#database-specific-connection-methods)
- [Connection Security](#connection-security)
- [Architecture Considerations](#architecture-considerations)
- [API Reference](#api-reference) ⭐ NEW

---

## Overview

Kno supports multiple database connection methods through a **database-agnostic** architecture:

| Method                | Use Case                               | Databases           | Complexity |
| --------------------- | -------------------------------------- | ------------------- | ---------- |
| **Local File**        | Development, local SQLite files        | SQLite              | Simple     |
| **Direct TCP**        | Local/Docker databases                 | PostgreSQL, MySQL   | Simple     |
| **SSH Tunnel**        | Remote databases behind firewalls      | PostgreSQL, MySQL   | Moderate   |
| **Connection Pooler** | Cloud databases (Supabase, Neon, etc.) | PostgreSQL (future) | Simple     |

> **⭐ NEW:** Connection methods are now **reusable components** independent of database types. Adding a new database (e.g., MongoDB) automatically works with all existing connection methods!

| Method                | Use Case                               | Databases         | Complexity |
| --------------------- | -------------------------------------- | ----------------- | ---------- |
| **Local File**        | Development, local SQLite files        | SQLite            | Simple     |
| **Direct TCP**        | Local/Docker databases                 | PostgreSQL, MySQL | Simple     |
| **SSH Tunnel**        | Remote databases behind firewalls      | PostgreSQL, MySQL | Moderate   |
| **Connection Pooler** | Cloud databases (Supabase, Neon, etc.) | PostgreSQL        | Simple     |

---

## Database-Agnostic Architecture ⭐ NEW

### Architecture Overview

Kno now uses a **layered architecture** that separates connection methods (how to reach the database) from database providers (how to speak the database protocol):

```
┌─────────────────────────────────────────────────────────────┐
│                  Application Layer                         │
│              (Commands, Frontend, etc.)                    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Connection Resolution Layer                    │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  DatabaseTarget + ConnectionMethod                   │   │
│  │  • What: database type, credentials, SSL            │   │
│  │  • How: Direct TCP, SSH Tunnel, Local File         │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│           Connection Method Layer (Reusable)                │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  DirectTcp  │  SshTunnel  │  LocalFile              │   │
│  │  (Reusable for all TCP databases)                    │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Database Provider Layer                        │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  SQLiteProvider  │  PostgreSQLProvider  │  MySQLProvider│
│  │  (Knows database protocol only)                       │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### Key Benefits

| Benefit              | Description                                                  | Example                                        |
| -------------------- | ------------------------------------------------------------ | ---------------------------------------------- |
| **Reusable Methods** | SSH tunnel works for PostgreSQL, MySQL, and future databases | Add MongoDB → SSH tunnel just works            |
| **Easier Extension** | Add new databases without modifying connection methods       | Connection pooler applies to all TCP databases |
| **Clean Separation** | Each layer has a single responsibility                       | Database providers don't know about SSH        |
| **Type Safety**      | Compile-time guarantees correct combinations                 | SQLite can't use DirectTcp                     |

### How It Works

#### Backend (Rust)

```rust
// 1. Define what to connect to
let target = DatabaseTarget::new(DatabaseType::PostgreSQL, "mydb", "user")
    .with_password("pass")
    .with_ssl(true);

// 2. Define how to reach it
let method = ConnectionMethod::SshTunnel {
    bastion: ssh_config,
    target_host: "db.internal",
    target_port: 5432,
};

// 3. Resolve connection
let resolver = create_resolver(&method)?;
let resolved = resolver.resolve().await?;

// 4. Connect
provider.connect_resolved(target, resolved).await?;
```

#### Frontend (TypeScript) - Future Design

```typescript
// Separated configuration
const config = {
  databaseType: 'PostgreSQL',
  database: { database: 'mydb', username: 'user' },
  connectionMethod: 'SshTunnel',
  methodConfig: { bastion: {...}, targetHost: 'db.internal' }
};
```

### Adding a New Database

With the new architecture, adding a new database type requires:

**Backend:**

1. Create `MongoDBProvider` (implements `DatabaseProvider`)
2. Add `DatabaseType::MongoDB` variant
3. Provider automatically works with all connection methods!

**Frontend:**

1. Add metadata to database registry
2. Dynamic forms automatically generated
3. Connection methods reused (no new SSH code needed)

---

## Connection Types

### 1. Local File Connections

**Supported Databases:** SQLite

**Use Cases:**

- Local development
- Embedded databases
- File-based data stores
- Mobile applications

**Connection Method:**

- Direct file path access
- No network protocol
- No authentication required
- File permissions control access

**Example Configuration:**

```typescript
{
  type: "SQLite",
  path: "/path/to/database.db",
  read_only: true  // Optional, for safety
}
```

**Connection Flow:**

```
Application → SQLite File (Direct I/O)
```

---

### 2. Direct TCP Connections

**Supported Databases:** PostgreSQL, MySQL

**Use Cases:**

- Local database servers
- Docker containers
- Databases on same network
- Development environments

**Connection Method:**

- TCP socket connection
- Standard database protocol
- Username/password authentication
- Optional SSL/TLS encryption

**Example Configuration:**

```typescript
{
  type: "PostgreSQL",
  host: "localhost",
  port: 5432,
  database: "mydb",
  username: "user",
  password: "pass",
  use_ssl: false
}
```

**Connection Flow:**

```
Application → TCP Socket → Database Server
```

---

### 3. SSH Tunnel Connections

**Supported Databases:** PostgreSQL, MySQL

**Use Cases:**

- Remote databases behind firewalls
- Cloud databases with SSH bastion
- Databases not directly accessible
- Production environments

**Connection Method:**

- SSH tunnel to bastion host
- Port forwarding through tunnel
- Database connection through forwarded port
- Supports password and private key authentication

**Example Configuration:**

```typescript
{
  type: "PostgreSQL",
  host: "postgres.internal",  // Internal hostname
  port: 5432,
  database: "mydb",
  username: "user",
  password: "pass",
  use_ssl: true,
  ssh_tunnel: {
    host: "bastion.example.com",
    port: 22,
    username: "sshuser",
    auth: {
      type: "Password",
      password: "sshpass"
    }
  }
}
```

**Connection Flow:**

```
Application → SSH Tunnel → SSH Bastion → Database Server
                (Local Port)    (Internal Network)
```

**How It Works:**

1. Kno establishes SSH connection to bastion
2. Local port is auto-assigned (e.g., 54321)
3. SSH forwards local port → remote database
4. Database connection uses `localhost:54321`
5. All traffic encrypted through SSH

---

### 4. Connection Pooler URLs

**Supported Databases:** PostgreSQL (Supabase, Neon, etc.)

**Use Cases:**

- Serverless databases
- Managed PostgreSQL services
- High-availability setups
- Multi-region deployments

**Connection Method:**

- Special connection string format
- Pooler handles connection management
- Transaction or session mode
- Requires SSL/TLS

**Example Connection Strings:**

**Supabase Direct:**

```
postgresql://postgres:[password]@db.[project].supabase.co:5432/postgres
```

**Supabase Pooler (Transaction Mode):**

```
postgresql://postgres.[project]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres
```

**Supabase Pooler (Session Mode):**

```
postgresql://postgres.[project]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres
```

**Neon Serverless:**

```
postgresql://[user]:[password]@[neon-id].neon.tech/neondb?sslmode=require
```

**CockroachDB:**

```
postgresql://root@[host]:26257/defaultdb?sslmode=require
```

**Connection Flow:**

```
Application → Pooler (TCP) → Database Cluster
                      (Connection Management)
```

---

## Connection String Formats

### PostgreSQL Connection Strings

**Standard Format:**

```
postgresql://[user[:password]@][host][:port][/database][?parameters]
```

**Examples:**

| Type            | Connection String                                                               | Use Case                  |
| --------------- | ------------------------------------------------------------------------------- | ------------------------- |
| Local           | `postgresql://user@localhost:5432/mydb`                                         | Development               |
| Remote          | `postgresql://user:pass@db.example.com:5432/mydb`                               | Remote server             |
| SSL             | `postgresql://user@localhost:5432/mydb?sslmode=require`                         | Encrypted                 |
| Supabase        | `postgresql://postgres:pass@db.project.supabase.co:5432/postgres`               | Supabase direct           |
| Supabase Pooler | `postgresql://postgres.project:pass@aws-0-us.pooler.supabase.com:6543/postgres` | Supabase transaction mode |
| Neon            | `postgresql://user:pass@id.neon.tech/neondb?sslmode=require`                    | Neon serverless           |

**Parameters:**

- `sslmode=require` - Force SSL (required for cloud databases)
- `sslmode=prefer` - Use SSL if available
- `connect_timeout=10` - Connection timeout in seconds
- `application_name=kno` - Identify connection in logs

### MySQL Connection Strings

**Standard Format:**

```
mysql://[user[:password]@][host][:port][/database][?parameters]
```

**Vitess-Aware Format (PlanetScale, TiDB):**

```
mysql://[user[:password]@][host][:port][/database][?parameters]
```

**Examples:**

| Type        | Connection String                                     | Use Case      |
| ----------- | ----------------------------------------------------- | ------------- |
| Local       | `mysql://user@localhost:3306/mydb`                    | Development   |
| Remote      | `mysql://user:pass@db.example.com:3306/mydb`          | Remote server |
| SSL         | `mysql://user@localhost:3306/mydb?ssl-mode=required`  | Encrypted     |
| PlanetScale | `mysql://user:pass@gateway.planetscale.com:3306/mydb` | PlanetScale   |
| TiDB        | `mysql://root@localhost:4000/test`                    | TiDB local    |

**Parameters:**

- `ssl-mode=required` - Force SSL
- `ssl-mode=preferred` - Use SSL if available
- `connect-timeout=10` - Connection timeout

---

## Database-Specific Connection Methods

### PostgreSQL

#### Direct Connection

```typescript
{
  type: "PostgreSQL",
  host: "localhost",
  port: 5432,
  database: "mydb",
  username: "postgres",
  password: "password",
  use_ssl: false
}
```

#### Supabase Direct Connection

```typescript
{
  type: "PostgreSQL",
  host: "db.project.supabase.co",
  port: 5432,
  database: "postgres",
  username: "postgres",
  password: "your-password",
  use_ssl: true  // Required for Supabase
}
```

#### Supabase Pooler Connection (Transaction Mode)

```typescript
{
  type: "PostgreSQL",
  host: "aws-0-us.pooler.supabase.com",
  port: 6543,  // Note: 6543 for transaction mode
  database: "postgres",
  username: "postgres.project",
  password: "your-password",
  use_ssl: true  // Required for Supabase
}
```

#### Neon Serverless Connection

```typescript
{
  type: "PostgreSQL",
  host: "xxx.neon.tech",
  port: 5432,
  database: "neondb",
  username: "your-username",
  password: "your-password",
  use_ssl: true  // Required for Neon
}
```

#### CockroachDB Connection

```typescript
{
  type: "PostgreSQL",
  host: "localhost",
  port: 26257,  // Default CockroachDB port
  database: "defaultdb",
  username: "root",
  password: "",  // Often empty for dev
  use_ssl: true  // Recommended for CockroachDB
}
```

### MySQL

#### Direct Connection

```typescript
{
  type: "MySQL",
  host: "localhost",
  port: 3306,
  database: "mydb",
  username: "root",
  password: "password",
  use_ssl: false
}
```

#### PlanetScale Connection

```typescript
{
  type: "MySQL",
  host: "gateway.planetscale.com",
  port: 3306,
  database: "mydb",
  username: "your-username",
  password: "your-password",
  use_ssl: true  // Required for PlanetScale
}
```

#### TiDB Connection

```typescript
{
  type: "MySQL",
  host: "localhost",
  port: 4000,  // Default TiDB port
  database: "test",
  username: "root",
  password: "",
  use_ssl: false
}
```

### SQLite

#### File Path Connection

```typescript
{
  type: "SQLite",
  path: "/path/to/database.db",
  read_only: true  // Recommended for safety
}
```

#### In-Memory Database (Testing)

```typescript
{
  type: "SQLite",
  path: ":memory:",
  read_only: false
}
```

---

## Connection Security

### SSL/TLS Encryption

**When to Use:**

- Remote database connections
- Cloud databases (Supabase, Neon, PlanetScale)
- Production environments
- Connections over untrusted networks

**Supported By:**

- PostgreSQL: `use_ssl: true`
- MySQL: `use_ssl: true`
- SQLite: N/A (file-based)

**SSL Certificate Verification:**

- Currently accepts invalid certificates (development mode)
- Production should validate certificates
- Future: Configurable certificate validation

### SSH Tunnel Security

**Benefits:**

- End-to-end encryption
- No database port exposure
- Works through firewalls
- Standard SSH authentication

**Authentication Methods:**

- Password authentication
- Private key authentication
- Private key with passphrase

**Key Storage:**

- OS keyring integration
- Credentials never written to disk
- Memory zeroization with `zeroize` crate

---

## Architecture Considerations

### Connection Pooling

**PostgreSQL:**

- Uses `deadpool-postgres` for connection pooling
- Default pool size: 10 connections
- Automatic recycling of stale connections
- Configurable pool parameters

**MySQL:**

- Uses `mysql_async` connection pool
- Default pool size: 5 connections
- Automatic connection management
- Configurable timeouts

**SQLite:**

- No pooling needed (single connection)
- Direct file I/O
- Read-only mode enforcement

### SSH Tunnel Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Kno Application                       │
├─────────────────────────────────────────────────────────┤
│  Connection Manager                                      │
│  ├─ Configures connection with SSH settings              │
│  ├─ Establishes SSH tunnel                               │
│  └─ Returns local port for database connection          │
├─────────────────────────────────────────────────────────┤
│  SSH Tunnel Service                                      │
│  ├─ Authenticates to SSH server                          │
│  ├─ Creates TCP listener on local port                  │
│  ├─ Spawns thread for tunnel forwarding                 │
│  └─ Manages tunnel lifecycle                            │
└─────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│  SSH Bastion Host                                        │
│  ├─ Accepts SSH connection                              │
│  ├─ Forwards to database port                           │
│  └─ Terminates at database server                       │
└─────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│  Database Server (PostgreSQL/MySQL)                      │
│  └─ Accepts connection from SSH bastion                 │
└─────────────────────────────────────────────────────────┘
```

### Connection Lifecycle

```
1. User provides connection config
   │
2. Kno resolves effective parameters
   │  ├─ If SSH tunnel: Establish tunnel, get local port
   │  └─ If direct: Use provided host/port
   │
3. Create connection pool
   │  ├─ PostgreSQL: deadpool-postgres
   │  └─ MySQL: mysql_async pool
   │
4. Test connection with SELECT 1
   │
5. Connection ready for queries
   │
6. On disconnect:
   │  ├─ Close connection pool
   │  ├─ Close SSH tunnel (if active)
   │  └─ Clean up resources
```

---

## Connection Modes by Deployment

### Development

- **Local SQLite**: File path
- **Local PostgreSQL**: localhost:5432
- **Docker PostgreSQL**: localhost:5433 (mapped port)
- **No SSL**: Optional
- **No SSH**: Not needed

### Staging

- **Remote PostgreSQL**: Direct TCP or SSH tunnel
- **SSL**: Recommended
- **SSH Tunnel**: If behind firewall

### Production

- **Cloud PostgreSQL**: Supabase/Neon with SSL
- **SSH Tunnel**: For private databases
- **SSL**: Required
- **Connection Pooling**: Essential

---

## Connection Parameter Reference

### Common Parameters

| Parameter  | Type    | Description             | Example                       |
| ---------- | ------- | ----------------------- | ----------------------------- |
| `host`     | string  | Database hostname or IP | `localhost`, `db.example.com` |
| `port`     | number  | Database port           | `5432`, `3306`                |
| `database` | string  | Database name           | `mydb`, `postgres`            |
| `username` | string  | Database user           | `postgres`, `root`            |
| `password` | string  | Database password       | `secret123`                   |
| `use_ssl`  | boolean | Enable SSL/TLS          | `true`, `false`               |

### SSH Tunnel Parameters

| Parameter                    | Type   | Description         | Example                  |
| ---------------------------- | ------ | ------------------- | ------------------------ |
| `ssh_tunnel.host`            | string | SSH server hostname | `bastion.example.com`    |
| `ssh_tunnel.port`            | number | SSH server port     | `22`, `2222`             |
| `ssh_tunnel.username`        | string | SSH username        | `sshuser`                |
| `ssh_tunnel.auth.type`       | string | Auth type           | `Password`, `PrivateKey` |
| `ssh_tunnel.auth.password`   | string | SSH password        | `sshpass`                |
| `ssh_tunnel.auth.keyPath`    | string | Path to private key | `/home/user/.ssh/id_rsa` |
| `ssh_tunnel.auth.passphrase` | string | Key passphrase      | `keypass`                |

---

## Testing Connections

### Quick Connection Test

```bash
# PostgreSQL
psql -h localhost -p 5432 -U testuser -d testdb

# MySQL
mysql -h localhost -P 3306 -u testuser -p testdb

# SQLite
sqlite3 /path/to/database.db
```

### Test Through SSH Tunnel

```bash
# Create SSH tunnel
ssh -f -N -L 5433:postgres.internal:5432 user@bastion

# Test connection
psql -h localhost -p 5433 -U user -d mydb

# Kill tunnel
pkill -f "5433:postgres.internal:5432"
```

---

## API Reference ⭐ NEW

### Core Types

#### DatabaseTarget

Represents **what** to connect to (database type, credentials, SSL).

```rust
pub struct DatabaseTarget {
    pub database_type: DatabaseType,
    pub database: String,
    pub username: String,
    pub password: Option<String>,
    pub ssl_config: Option<SslConfig>,
}

impl DatabaseTarget {
    pub fn new(db_type: DatabaseType, database: &str, username: &str) -> Self;
    pub fn with_password(self, password: String) -> Self;
    pub fn with_ssl(self, enabled: bool) -> Self;
}
```

#### ConnectionMethod

Represents **how** to reach the database.

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "method")]
pub enum ConnectionMethod {
    DirectTcp { host: String, port: u16 },
    SshTunnel {
        bastion: SshConfig,
        target_host: String,
        target_port: u16,
    },
    LocalFile { path: PathBuf, read_only: bool },
}
```

#### ConnectionEndpoint

The resolved endpoint after method resolution.

```rust
pub enum ConnectionEndpoint {
    Tcp { host: String, port: u16 },
    File { path: PathBuf },
}
```

#### ResolvedConnection

Contains the resolved endpoint and optional cleanup callback.

```rust
pub struct ResolvedConnection {
    pub endpoint: ConnectionEndpoint,
    pub cleanup: Option<CleanupCallback>,
}
```

### Connection Resolver Trait

```rust
#[async_trait]
pub trait ConnectionResolver: Send + Sync {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError>;
    fn name(&self) -> String;
}
```

Implementations:

- `DirectTcpResolver`
- `SshTunnelResolver`
- `LocalFileResolver`

### Factory Function

```rust
pub fn create_resolver(
    config: &ConnectionMethod,
) -> Result<Box<dyn ConnectionResolver>, DbError>
```

### Provider API

```rust
#[async_trait]
pub trait DatabaseProvider: Send + Sync {
    // New method (preferred)
    async fn connect_resolved(
        &mut self,
        target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()>;

    // Legacy method (backward compatible)
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()>;

    // ... other methods
}
```

### Usage Examples

#### Direct TCP Connection

```rust
let target = DatabaseTarget::new(DatabaseType::PostgreSQL, "mydb", "user")
    .with_password("pass".to_string());

let method = ConnectionMethod::DirectTcp {
    host: "localhost".to_string(),
    port: 5432,
};

let resolver = create_resolver(&method)?;
let resolved = resolver.resolve().await?;
provider.connect_resolved(target, resolved).await?;
```

#### SSH Tunnel Connection

```rust
let ssh_config = SshConfig {
    host: "bastion.example.com".to_string(),
    port: 22,
    username: "sshuser".to_string(),
    auth: SshAuth::Password { password: "...".to_string() },
    local_port: None,
};

let target = DatabaseTarget::new(DatabaseType::PostgreSQL, "mydb", "user")
    .with_password("pass".to_string());

let method = ConnectionMethod::SshTunnel {
    bastion: ssh_config,
    target_host: "db.internal".to_string(),
    target_port: 5432,
};

let resolver = create_resolver(&method)?;
let resolved = resolver.resolve().await?;
provider.connect_resolved(target, resolved).await?;
```

#### Legacy Configuration (Still Supported)

```rust
// Old format still works!
let config = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
    host: "localhost".to_string(),
    port: 5432,
    database: "mydb".to_string(),
    username: "user".to_string(),
    password: Some("pass".to_string()),
    use_ssl: false,
    ssh_tunnel: None,
});

provider.connect(config).await?;  // Automatically converted to new format
```

### Cleanup Management

```rust
// Cleanup is automatic when using connect_resolved()
// The cleanup callback is executed when the connection is dropped

// For manual cleanup:
let mut cleanup_handle = CleanupHandle::new();
cleanup_handle = cleanup_handle.with_port(local_port);
cleanup_handle.cleanup().await;
```

---

## See Also

- [SSH Tunnel Support](../network/SSH_TUNNEL.md) - SSH tunneling documentation
- [Database Connection Problems](./DATABASE_CONNECTION_PROBLEMS.md) - Troubleshooting guide
- [Testing Database Connections](./TESTING_DATABASE_CONNECTIONS.md) - Testing procedures
- [Giant Database Handling](./GIANT_DATABASE_HANDLING.md) - Large database strategies
