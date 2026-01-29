# Database-Agnostic Connection Method Architecture

## Executive Summary

**Problem:** Current architecture tightly couples connection methods with database types. Each provider implements its own connection logic, leading to code duplication (SSH tunneling in both PostgreSQL and MySQL providers) and making it difficult to add new connection methods.

**Solution:** Implement a layered architecture where connection methods are abstract, reusable components independent of database types.

**Key Benefit:** Adding a new connection method (e.g., HTTP proxy, WebSocket tunnel) requires implementing it once, and it becomes available to all database providers that support that protocol.

---

## Current Architecture Analysis

### Current Structure

```
ConnectionConfig (enum)
├── SQLite(SQLiteConfig)
├── PostgreSQL(PostgreSQLConfig)
│   └── ssh_tunnel: Option<SshConfig>
└── MySQL(MySQLConfig)
    └── ssh_tunnel: Option<SshConfig>

PostgreSQLProvider.connect():
    1. Check if ssh_tunnel is set
    2. If yes, establish SSH tunnel
    3. Create connection pool to localhost:tunnel_port
    4. Otherwise, connect directly to host:port
```

### Problems Identified

1. **Code Duplication:** SSH tunnel logic exists in both PostgreSQL and MySQL providers
2. **Tight Coupling:** Connection methods are embedded in database-specific configs
3. **Limited Extensibility:** Adding a new connection method requires modifying all providers
4. **Mixed Concerns:** Connection establishment logic mixed with database protocol logic

---

## Proposed Architecture

### Layered Design

```
┌─────────────────────────────────────────────────────────────┐
│                    Application Layer                        │
│              (Commands, Frontend, etc.)                    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  Connection Resolution Layer                │
│  ┌─────────────────────────────────────────────────────┐   │
│  │        ConnectionConfig (enhanced)                  │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ DatabaseTarget                             │     │   │
│  │  │ ├─ database_type: DatabaseType            │     │   │
│  │  │ ├─ database: String                        │     │   │
│  │  │ ├─ username: String                        │     │   │
│  │  │ └─ password: Option<String>                │     │   │
│  │  └────────────────────────────────────────────┘     │   │
│  │  ┌────────────────────────────────────────────┐     │   │
│  │  │ ConnectionMethod (layer of indirection)    │     │   │
│  │  │ ├─ DirectTcp                               │     │   │
│  │  │ │   └─ host, port                          │     │   │
│  │  ├─ SshTunnel                                │     │   │
│  │  │   ├─ bastion: SshConfig                    │     │   │
│  │  │   └─ target: TcpEndpoint                   │     │   │
│  │  ├─ LocalFile                                │     │   │
│  │  │   └─ path: PathBuf                         │     │   │
│  │  └─ ConnectionPoolerUrl (future)             │     │   │
│  │      └─ url: String                           │     │   │
│  │  └────────────────────────────────────────────┘     │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│               Connection Method Layer (NEW)                │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  trait ConnectionMethod                             │   │
│  │  ├─ async fn resolve(&self) -> ResolvedConnection  │   │
│  │  └─ async fn cleanup(&mut self)                    │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                              │
│  Implementations:                                           │
│  ├─ DirectTcpMethod                                        │
│  ├─ SshTunnelMethod                                        │
│  ├─ LocalFileMethod                                        │
│  └─ ConnectionPoolerMethod (future)                        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                Database Provider Layer                      │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  trait DatabaseProvider                             │   │
│  │  └─ async fn connect_resolved(                      │   │
│  │        &mut self,                                   │   │
│  │        target: DatabaseTarget,                      │   │
│  │        connection: ResolvedConnection               │   │
│  │    ) -> DbResult<()>                                │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                              │
│  Implementations:                                           │
│  ├─ SQLiteProvider (only LocalFileMethod)                 │
│  ├─ PostgreSQLProvider (any TCP-based method)             │
│  └─ MySQLProvider (any TCP-based method)                  │
└─────────────────────────────────────────────────────────────┘
```

---

## Detailed Design

### 1. Connection Resolution Layer

#### Resolved Connection Structure

```rust
/// Represents a resolved connection ready for database protocol.
/// This is the output of ConnectionMethod::resolve().
pub struct ResolvedConnection {
    /// The effective connection endpoint
    pub endpoint: ConnectionEndpoint,
    /// Optional cleanup callback (e.g., close SSH tunnel)
    pub cleanup: Option<Box<dyn FnOnce() -> BoxFuture<'static, ()> + Send>>,
}

/// Connection endpoint after resolution
pub enum ConnectionEndpoint {
    /// TCP endpoint (for PostgreSQL, MySQL)
    Tcp { host: String, port: u16 },
    /// File path (for SQLite)
    File { path: PathBuf },
}
```

#### Enhanced Configuration Structure

```rust
/// Database target information (protocol-agnostic)
pub struct DatabaseTarget {
    pub database_type: DatabaseType,
    pub database: String,
    pub username: String,
    pub password: Option<String>,
    pub ssl_config: Option<SslConfig>,
}

/// Connection method configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "method")]
pub enum ConnectionMethod {
    /// Direct TCP connection
    DirectTcp { host: String, port: u16 },

    /// Connection through SSH tunnel
    SshTunnel {
        bastion: SshConfig,
        target_host: String,
        target_port: u16,
    },

    /// Local file connection
    LocalFile { path: PathBuf, read_only: bool },

    /// Connection pooler URL (future)
    #[serde(rename = "connection_pooler")]
    ConnectionPoolerUrl { url: String },

    /// Auto-detect from connection string (future)
    ConnectionString { connection_string: String },
}

/// Combined connection configuration
pub struct ConnectionConfig {
    pub target: DatabaseTarget,
    pub method: ConnectionMethod,
}
```

### 2. Connection Method Layer (NEW)

#### Core Trait

```rust
/// Trait for connection methods that resolve to a usable endpoint.
#[async_trait]
pub trait ConnectionMethod: Send + Sync {
    /// Resolve the connection method to a concrete endpoint.
    ///
    /// This may involve:
    /// - Establishing SSH tunnels
    /// - Resolving hostnames
    /// - Validating file paths
    /// - Parsing connection strings
    async fn resolve(&self) -> Result<ResolvedConnection, DbError>;

    /// Get a display name for this connection method.
    fn name(&self) -> String;

    /// Test if this method is available/configured.
    async fn is_available(&self) -> bool;
}
```

#### Direct TCP Method Implementation

```rust
pub struct DirectTcpMethod {
    host: String,
    port: u16,
}

#[async_trait]
impl ConnectionMethod for DirectTcpMethod {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
        // Simply return the endpoint - no transformation needed
        Ok(ResolvedConnection {
            endpoint: ConnectionEndpoint::Tcp {
                host: self.host.clone(),
                port: self.port,
            },
            cleanup: None,
        })
    }

    fn name(&self) -> String {
        format!("Direct TCP ({}:{})", self.host, self.port)
    }

    async fn is_available(&self) -> bool {
        true // Always available
    }
}
```

#### SSH Tunnel Method Implementation

```rust
pub struct SshTunnelMethod {
    bastion: SshConfig,
    target_host: String,
    target_port: u16,
    active_tunnel: Option<SshTunnel>,
}

#[async_trait]
impl ConnectionMethod for SshTunnelMethod {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
        // Establish SSH tunnel
        let tunnel = SshTunnelService::establish_tunnel(
            &self.bastion,
            &self.target_host,
            self.target_port,
        ).await?;

        let local_port = tunnel.local_port();

        Ok(ResolvedConnection {
            endpoint: ConnectionEndpoint::Tcp {
                host: "127.0.0.1".to_string(),
                port: local_port,
            },
            cleanup: Some(Box::new(move || {
                Box::pin(async move {
                    let mut t = tunnel;
                    let _ = t.close().await;
                })
            })),
        })
    }

    fn name(&self) -> String {
        format!(
            "SSH Tunnel via {}@{}:{} -> {}:{}",
            self.bastion.username, self.bastion.host, self.bastion.port,
            self.target_host, self.target_port
        )
    }

    async fn is_available(&self) -> bool {
        // Test SSH authentication
        SshTunnelService::test_ssh_authentication(&self.bastion).await.is_ok()
    }
}
```

### 3. Database Provider Layer

#### Modified Provider Trait

```rust
#[async_trait]
pub trait DatabaseProvider: Send + Sync {
    /// Connect using a pre-resolved connection.
    async fn connect_resolved(
        &mut self,
        target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()>;

    // ... existing methods remain unchanged ...

    /// Legacy method for backward compatibility
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()> {
        let method = create_method_from_config(&config.method)?;
        let resolved = method.resolve().await?;
        self.connect_resolved(config.target, resolved).await
    }
}
```

#### PostgreSQL Provider Usage

```rust
#[async_trait]
impl DatabaseProvider for PostgreSQLProvider {
    async fn connect_resolved(
        &mut self,
        target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()> {
        let endpoint = match connection.endpoint {
            ConnectionEndpoint::Tcp { host, port } => (host, port),
            ConnectionEndpoint::File { .. } => {
                return Err(DbError::Config(
                    "PostgreSQL cannot use file connection".to_string()
                ));
            }
        };

        // Store cleanup callback for disconnect
        self.connection_cleanup = connection.cleanup;

        // Build connection config from resolved endpoint
        let mut db_config = Config::new();
        db_config.host = Some(endpoint.0);
        db_config.port = Some(endpoint.1);
        db_config.dbname = Some(target.database);
        db_config.user = Some(target.username);
        db_config.password = target.password;

        // Create pool with SSL if configured
        let pool = if target.ssl_config.map(|c| c.enabled).unwrap_or(false) {
            // ... TLS setup
        } else {
            db_config.create_pool(Some(Runtime::Tokio1), NoTls)?
        };

        // Test connection
        let client = pool.get().await?;
        client.query("SELECT 1", &[]).await?;

        self.pool = Some(pool);
        Ok(())
    }
}
```

---

## Migration Strategy

### Phase 1: Foundation (Non-Breaking)

1. Add new structures alongside existing ones
2. Mark old structures as `#[deprecated]`
3. Implement new connection method layer
4. Add adapter functions to convert old config to new format

```rust
// Backward compatibility adapter
impl From<PostgreSQLConfig> for (DatabaseTarget, ConnectionMethod) {
    fn from(config: PostgreSQLConfig) -> Self {
        let target = DatabaseTarget {
            database_type: DatabaseType::PostgreSQL,
            database: config.database,
            username: config.username,
            password: config.password,
            ssl_config: if config.use_ssl {
                Some(SslConfig { enabled: true })
            } else {
                None
            },
        };

        let method = if let Some(ssh) = config.ssh_tunnel {
            ConnectionMethod::SshTunnel {
                bastion: ssh,
                target_host: config.host,
                target_port: config.port,
            }
        } else {
            ConnectionMethod::DirectTcp {
                host: config.host,
                port: config.port,
            }
        };

        (target, method)
    }
}
```

### Phase 2: Gradual Migration

1. Update ConnectionManager to use new architecture
2. Update commands to accept new config format
3. Update frontend to send new config format
4. Keep old format working via adapters

### Phase 3: Cleanup

1. Remove deprecated structures
2. Remove adapter code
3. Update documentation

---

## Benefits of This Architecture

### 1. Code Reusability

- SSH tunnel logic exists in one place
- Any new connection method is immediately available to all providers

### 2. Easy Extension

**Adding HTTP Proxy Support:**

```rust
pub struct HttpProxyMethod {
    proxy_url: String,
    target_host: String,
    target_port: u16,
    auth: Option<ProxyAuth>,
}

#[async_trait]
impl ConnectionMethod for HttpProxyMethod {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
        // Establish proxy connection
        // Return local endpoint
    }
}
```

This single implementation works for PostgreSQL, MySQL, and any future TCP-based database.

### 3. Testability

```rust
#[cfg(test)]
pub struct MockConnectionMethod {
    should_fail: bool,
}

#[async_trait]
impl ConnectionMethod for MockConnectionMethod {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
        if self.should_fail {
            Err(DbError::Test("Mock failure".to_string()))
        } else {
            Ok(ResolvedConnection {
                endpoint: ConnectionEndpoint::Tcp {
                    host: "localhost".to_string(),
                    port: 5432,
                },
                cleanup: None,
            })
        }
    }
}
```

### 4. Clear Separation of Concerns

| Layer             | Responsibility                                          |
| ----------------- | ------------------------------------------------------- |
| ConnectionMethod  | HOW to reach the database (networking, tunnels)         |
| DatabaseProvider  | HOW to speak the database protocol (SQL, introspection) |
| ConnectionManager | Caching and lifecycle management                        |

---

## Example: Adding a New Connection Method

### Scenario: Adding WebSocket Tunnel Support

**Before (Current):**

- Modify PostgreSQL provider
- Modify MySQL provider
- Duplicate logic

**After (Proposed):**

- Implement `WebSocketTunnelMethod` once
- All TCP-based providers gain WebSocket support automatically

```rust
pub struct WebSocketTunnelMethod {
    ws_url: String,
    target_host: String,
    target_port: u16,
}

#[async_trait]
impl ConnectionMethod for WebSocketTunnelMethod {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
        let tunnel = establish_ws_tunnel(&self.ws_url, &self.target_host, self.target_port).await?;
        Ok(ResolvedConnection {
            endpoint: ConnectionEndpoint::Tcp {
                host: "127.0.0.1".to_string(),
                port: tunnel.local_port(),
            },
            cleanup: Some(Box::new(move || { /* cleanup */ })),
        })
    }
}
```

---

## Implementation Checklist

### Core Infrastructure

- [ ] Define `ConnectionEndpoint` enum
- [ ] Define `ResolvedConnection` struct
- [ ] Define `DatabaseTarget` struct
- [ ] Define new `ConnectionMethod` enum
- [ ] Define `ConnectionMethod` trait

### Method Implementations

- [ ] Implement `DirectTcpMethod`
- [ ] Implement `SshTunnelMethod` (migrate existing logic)
- [ ] Implement `LocalFileMethod`
- [ ] Add `ConnectionMethodFactory` for creating methods from config

### Provider Updates

- [ ] Add `connect_resolved()` to `DatabaseProvider` trait
- [ ] Update `PostgreSQLProvider` to use `connect_resolved()`
- [ ] Update `MySQLProvider` to use `connect_resolved()`
- [ ] Update `SQLiteProvider` to use `connect_resolved()`
- [ ] Keep legacy `connect()` for backward compatibility

### Testing

- [ ] Unit tests for each connection method
- [ ] Integration tests for end-to-end connections
- [ ] Test backward compatibility with old config format
- [ ] Test cleanup/shutdown of resources

### Documentation

- [ ] Update DATABASE_CONNECTION_METHODS.md
- [ ] Add architecture diagrams
- [ ] Document migration path for existing code

---

## Timeline Estimate

| Phase                | Tasks                                  | Estimated Effort |
| -------------------- | -------------------------------------- | ---------------- |
| 1 - Foundation       | Core structures, traits, direct method | 2-3 days         |
| 2 - SSH Migration    | Migrate SSH logic to new layer         | 1-2 days         |
| 3 - Provider Updates | Update all providers                   | 2-3 days         |
| 4 - Testing          | Unit and integration tests             | 2-3 days         |
| 5 - Documentation    | Update docs and examples               | 1 day            |
| **Total**            |                                        | **8-12 days**    |

---

## Risks and Mitigations

| Risk                          | Impact | Mitigation                                    |
| ----------------------------- | ------ | --------------------------------------------- |
| Breaking existing connections | High   | Maintain backward compatibility with adapters |
| Increased complexity          | Medium | Clear documentation, examples                 |
| Performance overhead          | Low    | Minimal - only adds one layer of indirection  |
| Testing complexity            | Medium | Mock connection methods for unit tests        |

---

## Future Extensions

With this architecture in place, adding new connection methods becomes straightforward:

1. **Connection Pooler Support** - Implement `ConnectionPoolerMethod`
2. **HTTP Proxy Support** - Implement `HttpProxyMethod`
3. **WebSocket Tunnels** - Implement `WebSocketTunnelMethod`
4. **VPN Integration** - Implement `VpnTunnelMethod`
5. **Smart Routing** - Implement `AutoRoutingMethod` that chooses best path

Each new method is immediately available to all database providers without modification.
