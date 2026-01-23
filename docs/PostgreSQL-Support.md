# PostgreSQL Support

DBLens now supports PostgreSQL databases in addition to SQLite.

## Features

### Implemented

- ✅ Full schema introspection (tables, columns, constraints, indexes, relationships)
- ✅ PostgreSQL-specific metadata querying via `information_schema` and `pg_catalog`
- ✅ Connection pooling with `deadpool-postgres`
- ✅ SSL/TLS support via `native-tls`
- ✅ Read-only connection support
- ✅ Table and column statistics
- ✅ Foreign key relationship detection
- ✅ Multi-schema support
- ✅ Materialized view support

### Provider Architecture

The application uses a modular provider pattern that allows seamless switching between database types:

```rust
// Factory automatically creates the right provider
let provider = ProviderFactory::create(connection_config).await?;
```

## Configuration

### PostgreSQL Connection Config

```json
{
  "type": "PostgreSQL",
  "host": "localhost",
  "port": 5432,
  "database": "mydb",
  "username": "postgres",
  "password": null, // Retrieved from secure credential store
  "use_ssl": false
}
```

### Connection Parameters

| Parameter | Type   | Required | Default | Description                           |
| --------- | ------ | -------- | ------- | ------------------------------------- |
| host      | String | Yes      | -       | PostgreSQL server hostname/IP         |
| port      | u16    | Yes      | -       | PostgreSQL server port (usually 5432) |
| database  | String | Yes      | -       | Database name                         |
| username  | String | Yes      | -       | PostgreSQL username                   |
| password  | String | No       | None    | Password (stored in OS keychain)      |
| use_ssl   | bool   | No       | false   | Enable SSL/TLS connection             |

## Schema Introspection

### Supported Metadata

1. **Tables and Views**
   - Regular tables (`BASE TABLE`)
   - Views (`VIEW`)
   - Materialized views (`MATERIALIZED VIEW`)
   - Schema organization support
   - Table comments via `obj_description()`
   - Row count estimates from `pg_class.reltuples`

2. **Columns**
   - Column names, types, and positions
   - Nullability constraints
   - Default values
   - Primary key detection
   - Column comments via `col_description()`

3. **Constraints**
   - Primary keys
   - Foreign keys with referenced tables/columns
   - Unique constraints
   - Check constraints

4. **Indexes**
   - Index names and columns
   - Unique index detection
   - Primary key index identification
   - Partial index support

5. **Relationships**
   - Explicit foreign key relationships
   - Source and target tables/columns
   - Full relationship metadata

### Statistics Gathering

**Table Statistics:**

- Row count via `COUNT(*)`
- Table size via `pg_total_relation_size()`
- Disk usage information

**Column Statistics:**

- Null value counts
- Distinct value counts
- Min/max values (converted to text)

## Implementation Details

### Database Provider: `PostgreSQLProvider`

**Location:** `src-tauri/src/database/providers/postgresql.rs`

**Key Features:**

- Async connection handling with tokio-postgres
- Connection pooling (deadpool-postgres)
- Configurable TLS support
- PostgreSQL-specific introspection queries
- Information schema-based metadata extraction

### Connection Pool Configuration

```rust
- Pool Type: deadpool-postgres
- Recycling Method: Fast
- Runtime: Tokio 1.x
```

### SSL/TLS Support

When `use_ssl: true`:

- Uses `native-tls` TLS connector
- Currently accepts invalid certificates for development
- Production deployments should configure proper certificate validation

## Migration from SQLite

All commands automatically detect the database type from the workspace configuration:

```rust
// This works for both SQLite and PostgreSQL
let provider = ProviderFactory::create(workspace.connection_config).await?;
let introspection_service = IntrospectionService::new(provider);
let schema = introspection_service.analyze_schema().await?;
```

No code changes needed in commands - the factory pattern handles provider selection.

## Testing

### Integration Tests

PostgreSQL integration tests can be added following the same pattern as SQLite:

```rust
use local_ts_lib::database::providers::postgresql::PostgreSQLProvider;

#[tokio::test]
async fn test_postgresql_connection() {
    let mut provider = PostgreSQLProvider::new();
    let config = PostgreSQLConfig {
        host: "localhost".to_string(),
        port: 5432,
        database: "testdb".to_string(),
        username: "postgres".to_string(),
        password: Some("password".to_string()),
        use_ssl: false,
    };

    let result = provider.connect(ConnectionConfig::PostgreSQL(config)).await;
    assert!(result.is_ok());
}
```

### Test Database Setup

Use Docker to quickly spin up a PostgreSQL test instance:

```bash
docker run --name postgres-test \
  -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=testdb \
  -p 5432:5432 \
  -d postgres:17
```

## Known Limitations

1. **Last Modified Tracking:** PostgreSQL doesn't track table modification times by default (returns `None`)
2. **SSL Certificate Validation:** Currently disabled for development (should be enabled for production)
3. **Read-Only Mode:** Not enforced at PostgreSQL level (application-level flag only)
4. **Schema Filtering:** Automatically excludes `pg_catalog` and `information_schema` schemas

## Future Enhancements

- [ ] SSH tunnel support for remote connections
- [ ] PostgreSQL-specific optimizations (EXPLAIN ANALYZE integration)
- [ ] Role and permission introspection
- [ ] Stored procedure/function metadata
- [ ] Trigger metadata
- [ ] Partition table support
- [ ] Advanced statistics via `pg_stats`
- [ ] Query performance insights
- [ ] Connection string parsing
- [ ] SSL certificate validation configuration

## Troubleshooting

### Connection Failures

**Error:** "Failed to connect to database"

- Check hostname and port
- Verify PostgreSQL is running: `pg_isready -h localhost -p 5432`
- Check firewall rules
- Verify credentials

**Error:** "Database does not exist"

- Ensure database name is correct
- Create database: `CREATE DATABASE mydb;`

**Error:** "SSL required"

- Set `use_ssl: true` in connection config
- Verify PostgreSQL SSL configuration

### Performance Issues

**Slow schema introspection:**

- Large databases may take longer to introspect
- Consider filtering schemas if needed
- Check PostgreSQL statistics are up to date: `ANALYZE;`

## Dependencies

```toml
tokio-postgres = { version = "0.7", features = ["with-chrono-0_4", "with-serde_json-1"] }
deadpool-postgres = "0.14"
postgres-native-tls = "0.5"
native-tls = "0.2"
```

## Example Usage

### Creating a PostgreSQL Workspace

```typescript
// Frontend code
const workspaceConfig = {
  name: "Production Database",
  databaseType: "PostgreSQL",
  connectionConfig: {
    type: "PostgreSQL",
    host: "db.example.com",
    port: 5432,
    database: "production",
    username: "readonly_user",
    use_ssl: true,
  },
};

const workspace = await invoke("create_workspace", { config: workspaceConfig });
```

### Introspecting Schema

```rust
// Backend - same code works for SQLite and PostgreSQL!
let provider = ProviderFactory::create(workspace.connection_config).await?;
let service = IntrospectionService::new(provider);
let schema = service.analyze_schema().await?;

println!("Found {} tables", schema.tables.len());
```

## Architecture Benefits

The modular provider architecture provides:

1. **Database Agnostic Commands:** Commands don't know or care about the database type
2. **Easy Extension:** Adding MySQL support just requires implementing `DatabaseProvider`
3. **Consistent API:** Same metadata structures regardless of database
4. **Type Safety:** Rust's type system ensures correct usage
5. **Testability:** Each provider can be tested independently

## References

- [PostgreSQL Information Schema](https://www.postgresql.org/docs/current/information-schema.html)
- [PostgreSQL System Catalogs](https://www.postgresql.org/docs/current/catalogs.html)
- [tokio-postgres Documentation](https://docs.rs/tokio-postgres/)
- [deadpool-postgres Documentation](https://docs.rs/deadpool-postgres/)
