# Database Connection Migration Guide

**Status:** Phase 4 - Configuration Migration
**Last Updated:** 2025-01-28

---

## Overview

This guide explains how to migrate from the legacy database connection configuration to the new database-agnostic connection method architecture.

### Key Changes

The new architecture separates **connection methods** (how to reach the database) from **database providers** (how to speak the database protocol). This enables:

1. **Reusable connection methods** - SSH tunnels, direct TCP, etc. work with any database
2. **Easier extension** - Add new connection methods without modifying database providers
3. **Cleaner separation of concerns** - Each layer has a single responsibility

---

## Architecture Comparison

### Legacy Architecture

```
ConnectionConfig::PostgreSQL {
    host: String,
    port: u16,
    database: String,
    username: String,
    password: Option<String>,
    use_ssl: bool,
    ssh_tunnel: Option<SshConfig>,  // ← Tightly coupled
}
```

**Problem:** SSH tunnel logic is embedded in the PostgreSQL config.

### New Architecture

```
DatabaseTarget {                    // ← What to connect
    database_type: DatabaseType,
    database: String,
    username: String,
    password: Option<String>,
    ssl_config: Option<SslConfig>,
}

ConnectionMethod::SshTunnel {       // ← How to reach it
    bastion: SshConfig,
    target_host: String,
    target_port: u16,
}
```

**Benefit:** SSH tunnel is now a reusable connection method.

---

## Migration Approaches

### Option 1: No Code Changes (Recommended)

The legacy `ConnectionConfig` format continues to work through automatic conversion.

```rust
// This still works - automatic conversion happens internally
let config = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
    host: "localhost".to_string(),
    port: 5432,
    database: "mydb".to_string(),
    username: "user".to_string(),
    password: Some("pass".to_string()),
    use_ssl: false,
    ssh_tunnel: None,
});

provider.connect(config).await?;
```

### Option 2: Gradual Migration

Use helper functions to convert old config to new format:

```rust
use crate::database::config::ConnectionConfig;
use crate::database::methods::{DatabaseTarget, ConnectionMethod};
use crate::database::methods::create_resolver;

// Convert legacy config to new format
fn convert_config(config: ConnectionConfig) -> (DatabaseTarget, ConnectionMethod) {
    match config {
        ConnectionConfig::PostgreSQL(cfg) => {
            let mut target = DatabaseTarget::new(
                DatabaseType::PostgreSQL,
                &cfg.database,
                &cfg.username,
            );
            if let Some(pwd) = cfg.password {
                target = target.with_password(pwd);
            }
            if cfg.use_ssl {
                target = target.with_ssl(true);
            }

            let method = if let Some(ssh) = cfg.ssh_tunnel {
                ConnectionMethod::SshTunnel {
                    bastion: ssh,
                    target_host: cfg.host,
                    target_port: cfg.port,
                }
            } else {
                ConnectionMethod::DirectTcp {
                    host: cfg.host,
                    port: cfg.port,
                }
            };

            (target, method)
        }
        // ... other database types
    }
}

// Use the new format
let (target, method) = convert_config(config);
let resolver = create_resolver(&method)?;
let resolved = resolver.resolve().await?;
provider.connect_resolved(target, resolved).await?;
```

### Option 3: Direct New Format (For New Code)

New code can use the new format directly:

```rust
use crate::database::methods::{DatabaseTarget, ConnectionMethod, create_resolver};

// Step 1: Define what to connect to
let mut target = DatabaseTarget::new(
    DatabaseType::PostgreSQL,
    "mydb",
    "user"
);
target = target.with_password("pass");

// Step 2: Define how to reach it
let method = ConnectionMethod::DirectTcp {
    host: "localhost".to_string(),
    port: 5432,
};

// Step 3: Resolve and connect
let resolver = create_resolver(&method)?;
let resolved = resolver.resolve().await?;
provider.connect_resolved(target, resolved).await?;
```

---

## Configuration Examples

### SQLite - Direct File

**Legacy:**

```rust
let config = ConnectionConfig::SQLite(SQLiteConfig {
    path: PathBuf::from("/path/to/db.sqlite"),
    read_only: false,
});
provider.connect(config).await?;
```

**New:**

```rust
let target = DatabaseTarget::new(DatabaseType::SQLite, "/path/to/db.sqlite", "");
let method = ConnectionMethod::LocalFile {
    path: PathBuf::from("/path/to/db.sqlite"),
    read_only: false,
};
let resolver = create_resolver(&method)?;
let resolved = resolver.resolve().await?;
provider.connect_resolved(target, resolved).await?;
```

### PostgreSQL - Direct TCP

**Legacy:**

```rust
let config = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
    host: "localhost".to_string(),
    port: 5432,
    database: "mydb".to_string(),
    username: "user".to_string(),
    password: Some("pass".to_string()),
    use_ssl: true,
    ssh_tunnel: None,
});
provider.connect(config).await?;
```

**New:**

```rust
let mut target = DatabaseTarget::new(DatabaseType::PostgreSQL, "mydb", "user");
target = target.with_password("pass").with_ssl(true);

let method = ConnectionMethod::DirectTcp {
    host: "localhost".to_string(),
    port: 5432,
};

let resolver = create_resolver(&method)?;
let resolved = resolver.resolve().await?;
provider.connect_resolved(target, resolved).await?;
```

### PostgreSQL - SSH Tunnel

**Legacy:**

```rust
let ssh_config = SshConfig {
    host: "bastion.example.com".to_string(),
    port: 22,
    username: "sshuser".to_string(),
    password: Some("sshpass".to_string()),
    private_key_path: None,
    passphrase: None,
};

let config = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
    host: "db.internal".to_string(),
    port: 5432,
    database: "mydb".to_string(),
    username: "dbuser".to_string(),
    password: Some("dbpass".to_string()),
    use_ssl: false,
    ssh_tunnel: Some(ssh_config),
});
provider.connect(config).await?;
```

**New:**

```rust
let mut target = DatabaseTarget::new(DatabaseType::PostgreSQL, "mydb", "dbuser");
target = target.with_password("dbpass");

let ssh_config = SshConfig {
    host: "bastion.example.com".to_string(),
    port: 22,
    username: "sshuser".to_string(),
    password: Some("sshpass".to_string()),
    private_key_path: None,
    passphrase: None,
};

let method = ConnectionMethod::SshTunnel {
    bastion: ssh_config,
    target_host: "db.internal".to_string(),
    target_port: 5432,
};

let resolver = create_resolver(&method)?;
let resolved = resolver.resolve().await?;
provider.connect_resolved(target, resolved).await?;
```

---

## Connection Method Reference

### DirectTcp

For direct TCP connections to PostgreSQL or MySQL.

```rust
ConnectionMethod::DirectTcp {
    host: String,
    port: u16,
}
```

### SshTunnel

For connections through an SSH bastion host.

```rust
ConnectionMethod::SshTunnel {
    bastion: SshConfig,
    target_host: String,
    target_port: u16,
}
```

### LocalFile

For local SQLite database files.

```rust
ConnectionMethod::LocalFile {
    path: PathBuf,
    read_only: bool,
}
```

### ConnectionPooler (Future)

For connection through PgBouncer or similar poolers.

```rust
ConnectionMethod::ConnectionPoolerUrl {
    url: String,
}
```

---

## Backward Compatibility

### Guaranteed Support

The legacy `ConnectionConfig` format will continue to work through automatic conversion. No breaking changes are planned.

### Deprecation Timeline

- **Phase 1-3 (Current):** New architecture implemented, legacy format fully supported
- **Phase 4 (Current):** Migration guide and helper functions
- **Phase 5-6:** Monitoring and documentation
- **Phase 7 (Future):** After migration period, legacy configs may be deprecated

---

## Troubleshooting

### Issue: Connection fails with "endpoint not found"

**Cause:** The connection method resolver failed to create an endpoint.

**Solution:** Check that:

- For DirectTcp: Host and port are correct
- For SshTunnel: SSH credentials and network access are valid
- For LocalFile: File path exists (or use `:memory:` for in-memory)

### Issue: Cleanup callback not executing

**Cause:** The cleanup callback ownership wasn't transferred correctly.

**Solution:** The cleanup callback is automatically handled by `connect_resolved()`. Ensure you're using the provider's `connect()` or `connect_resolved()` method, not manually creating connections.

### Issue: "Method not supported for database type"

**Cause:** Trying to use an incompatible connection method (e.g., TCP with SQLite).

**Solution:**

- SQLite only supports `LocalFile` method
- PostgreSQL/MySQL support `DirectTcp` and `SshTunnel` methods

---

## Best Practices

### 1. Use the Legacy Format for Existing Code

If your code already works with `ConnectionConfig`, no immediate changes are needed.

### 2. Use New Format for New Features

For new connection scenarios (like connection poolers), use the new format directly.

### 3. Leverage Connection Reuse

The new architecture makes it easier to cache and reuse connection methods across multiple database connections.

### 4. Test Migrations Gradually

When migrating, test each connection method separately:

1. Test DirectTcp connections first
2. Test SshTunnel connections
3. Test LocalFile connections
4. Test error handling and cleanup

---

## API Reference

### DatabaseTarget

```rust
impl DatabaseTarget {
    pub fn new(
        database_type: DatabaseType,
        database: &str,
        username: &str,
    ) -> Self;

    pub fn with_password(self, password: String) -> Self;
    pub fn with_ssl(self, enabled: bool) -> Self;
}
```

### ConnectionMethod

```rust
pub enum ConnectionMethod {
    DirectTcp { host: String, port: u16 },
    SshTunnel {
        bastion: SshConfig,
        target_host: String,
        target_port: u16,
    },
    LocalFile {
        path: PathBuf,
        read_only: bool,
    },
    ConnectionPoolerUrl { url: String },
}
```

### ConnectionResolver

```rust
#[async_trait]
pub trait ConnectionResolver: Send + Sync {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError>;
    fn name(&self) -> String;
}
```

---

## Additional Resources

- [Database Connection Methods Documentation](../database/DATABASE_CONNECTION_METHODS.md)
- [Implementation Plan](../implementation/connection-method-refactoring.md)
- [Architecture Overview](../architecture/connection-methods.md)

---

## Support

For issues or questions about the migration:

1. Check this guide first
2. Review the test cases in `src-tauri/src/database/methods/tests.rs`
3. Open an issue with details about your specific use case
