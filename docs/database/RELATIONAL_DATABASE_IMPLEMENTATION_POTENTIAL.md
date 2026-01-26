# Relational Database Implementation Potential

Analysis of which popular relational databases can be implemented with minimal effort using the current `DatabaseProvider` trait architecture.

## Summary Matrix

| Database        | Effort Level    | Rust Driver      | Protocol Compatible   | SSH Support   | Notes                    |
| --------------- | --------------- | ---------------- | --------------------- | ------------- | ------------------------ |
| **MariaDB**     | ✅ **Trivial**  | `mysql_async`    | MySQL-compatible      | ✅ Existing   | Shares driver with MySQL |
| **CockroachDB** | ✅ **Minimal**  | `tokio-postgres` | PostgreSQL-compatible | ✅ Existing   | Wire protocol compatible |
| **TimescaleDB** | ✅ **Minimal**  | `tokio-postgres` | PostgreSQL extension  | ✅ Existing   | Uses PostgreSQL driver   |
| **YugabyteDB**  | ✅ **Minimal**  | `tokio-postgres` | PostgreSQL-compatible | ✅ Existing   | YSQL is PostgreSQL API   |
| **DuckDB**      | ⚡ **Low**      | `duckdb-rs`      | Unique                | N/A           | Embedded, like SQLite    |
| **SQL Server**  | 🔧 **Moderate** | `tiberius`       | Unique                | ⚠️ Needs impl | Popular, mature driver   |
| **Oracle**      | 🔧 **Moderate** | `oracle`         | Unique                | ⚠️ Needs impl | Licensing considerations |
| **ClickHouse**  | 🔧 **Moderate** | `clickhouse-rs`  | Unique                | ⚠️ Needs impl | Column-oriented nuances  |

---

## Effort Level Categories

### ✅ Trivial (1-2 hours)

**MariaDB** - A drop-in fork of MySQL with enhanced features.

**Why trivial:**

- Uses the exact same `mysql_async` driver already in `Cargo.toml`
- Connection parameters are identical to MySQL
- System catalog queries are the same (`information_schema`)
- SSH tunnel support works unchanged

**Implementation:**

```rust
// No code changes needed - just add to ConnectionConfig enum:
ConnectionConfig::MariaDB(MariaDBConfig)
```

**What users get:**

- MariaDB-specific features (optimistic concurrency, extended analytics)
- Compatible with all existing MySQL 5.7+ databases

---

### ✅ Minimal (4-8 hours)

**CockroachDB** - Distributed SQL database built on PostgreSQL wire protocol.

**Why minimal:**

- Fully compatible with PostgreSQL wire protocol
- Uses existing `tokio-postgres` driver
- Standard `information_schema` and `pg_catalog` queries work
- SSH tunnel support unchanged

**Implementation:**

- Add `CockroachDBConfig` variant
- May need slight query adjustments for `pg_class` system tables
- Add cluster topology introspection (bonus feature)

**What users get:**

- Distributed database support
- Automatic replication and fault tolerance
- Geo-partitioning capabilities

---

**TimescaleDB** - PostgreSQL extension for time-series data.

**Why minimal:**

- It's a PostgreSQL extension, not a separate database
- Uses existing PostgreSQL driver and queries
- Same SSH tunnel support

**Implementation:**

- Detect hypertable metadata from `timescaledb.*` catalogs
- Add time-series specific statistics (compression, chunk info)

**What users get:**

- Time-series optimization insights
- Hypertable and chunk visualization
- Continuous aggregate introspection

---

**YugabyteDB** - Distributed SQL with PostgreSQL-compatible API (YSQL).

**Why minimal:**

- YSQL API is PostgreSQL wire protocol compatible
- Uses existing `tokio-postgres` driver
- System catalogs match PostgreSQL

**Implementation:**

- Similar to CockroachDB
- May add tablet server introspection (distributed architecture)

**What users get:**

- Multi-region distributed database
- PostgreSQL compatibility at scale
- NoSQL features (YCQL) in future

---

### ⚡ Low (1-2 days)

**DuckDB** - In-process analytical database (similar to SQLite but for analytics).

**Why low:**

- Single-file embedded database like SQLite
- Mature Rust driver: `duckdb-rs`
- Column-oriented design for analytics
- No network layer needed (local only)

**Implementation tasks:**

1. Add `duckdb` and `duckdb-loadable` to dependencies
2. Implement `DatabaseProvider` trait for DuckDB
3. Query system catalogs for schema metadata
4. Add SQL extensions introspection (JSON, parquet, etc.)

**What users get:**

- Fast analytics on local data files (Parquet, CSV, JSON)
- In-memory query processing
- No server setup required

**Code sketch:**

```rust
pub struct DuckDBProvider {
    connection: Option<Connection>,
}

#[async_trait]
impl DatabaseProvider for DuckDBProvider {
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()> {
        let db_config = match config {
            ConnectionConfig::DuckDB(cfg) => cfg,
            _ => return Err(DbError::Config("Expected DuckDB config")),
        };
        // DuckDB is synchronous, wrap in spawn_blocking
        self.connection = Some(tokio::task::spawn_blocking(move || {
            Connection::open(&db_config.path)
        }).await??);
        Ok(())
    }

    async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
        // Query duckdb_tables() system function
    }
}
```

---

### 🔧 Moderate (3-5 days)

**SQL Server (MSSQL)** - Microsoft's enterprise relational database.

**Why moderate:**

- Different wire protocol (TDS)
- Mature async Rust driver: `tiberius`
- System catalog structure differs from PostgreSQL/MySQL
- May need SSH tunnel adjustments (Windows authentication)

**Implementation tasks:**

1. Add `tiberius` and `maybe-tls` to dependencies
2. Implement `DatabaseProvider` trait
3. Write SQL Server-specific catalog queries:
   - `INFORMATION_SCHEMA.TABLES`
   - `sys.columns`, `sys.indexes`, `sys.foreign_keys`
4. Handle Windows authentication (Integrated Security)
5. SSH tunnel through bastion hosts

**What users get:**

- Enterprise Microsoft database support
- Stored procedure introspection
- Linked server awareness

---

**Oracle Database** - Enterprise relational database.

**Why moderate:**

- Mature driver: `oracle` crate (rust-oracle)
- More complex system catalog (`ALL_TABLES`, `USER_TAB_COLUMNS`)
- Oracle-specific data types (VARCHAR2, CLOB, BFILE, etc.)
- Potential licensing concerns with Oracle client libraries

**Implementation tasks:**

1. Add `oracle` dependency
2. Handle Oracle connection strings (TNS format)
3. Write Oracle-specific catalog queries
4. Map Oracle types to common metadata types
5. Add support for PL/SQL package introspection

**Caveats:**

- Oracle Instant Client may need to be installed separately
- Licensing restrictions on Oracle drivers
- More complex connection pooling

---

**ClickHouse** - Column-oriented analytical database.

**Why moderate:**

- Different data model (columnar vs row-oriented)
- Mature async driver: `clickhouse-rs`
- SQL dialect has significant differences
- Less standard `information_schema` support

**Implementation tasks:**

1. Add `clickhouse-rs` dependency
2. Adapt to ClickHouse query patterns (cluster, replication)
3. Handle MergeTree table engines
4. Query `system.*` tables instead of `information_schema`
5. Add table engine introspection

**What users get:**

- Analytical database insights
- Column storage optimization visualization
- Cluster and shard awareness

---

## Implementation Roadmap

### Phase 1: Quick Wins (Week 1)

1. **MariaDB** - Add configuration variant only
2. **CockroachDB** - Detect and flag PostgreSQL-compatible instances
3. **TimescaleDB** - Add extension detection

### Phase 2: Analytics Support (Week 2)

4. **DuckDB** - Full implementation for local analytics

### Phase 3: Enterprise (Week 3-4)

5. **SQL Server** - Enterprise Microsoft support
6. **Oracle** - Enterprise Oracle support (evaluate licensing first)

### Phase 4: Analytics at Scale (Week 5)

7. **ClickHouse** - Columnar database support

---

## Dependency Additions

```toml
# For SQL Server
tiberius = { version = "0.12", features = ["sql-browser-tokio", "bigdecimal"] }
maybe-tls = "0.1"

# For DuckDB
duckdb = { version = "1", features = ["bundled"] }

# For Oracle (evaluate licensing first)
oracle = { version = "0.6", features = ["tokio"] }

# For ClickHouse
clickhouse = { version = "0.12", features = ["tokio_io", "test-util"] }
```

---

## Testing Strategy

For each new database provider:

1. **Docker Compose** - Add local test database
2. **SSH Tunnel** - Test remote connection through bastion
3. **Schema Coverage** - Test tables, columns, constraints, indexes, relationships
4. **Statistics** - Verify table and column stats queries
5. **Query** - Test data pagination

See `docs/database/TESTING_DATABASE_CONNECTIONS.md` for existing patterns.

---

## Decision Criteria

When prioritizing which databases to implement:

| Criteria                  | Weight |
| ------------------------- | ------ |
| User demand               | ⭐⭐⭐ |
| Rust driver maturity      | ⭐⭐⭐ |
| Implementation complexity | ⭐⭐   |
| SSH tunnel compatibility  | ⭐⭐   |
| Market share              | ⭐     |
| Data model similarity     | ⭐     |

**Recommendation:** Implement in effort order (trivial → minimal → low → moderate) unless user demand indicates otherwise.

---

## Managed Database Platforms

Most popular PostgreSQL/MySQL hosting services work with existing providers without code changes.

### ✅ Drop-in Compatible (No Implementation Needed)

| Platform             | Database Engine             | Connection Method | Special Features         |
| -------------------- | --------------------------- | ----------------- | ------------------------ |
| **Supabase**         | PostgreSQL                  | Direct or SSH     | Auth, storage, real-time |
| **Neon**             | PostgreSQL                  | Direct            | Serverless, branching    |
| **Railway**          | PostgreSQL/MySQL            | Direct            | Simple deployment        |
| **PlanetScale**      | MySQL (Vitess)              | Direct            | Branching, sharding      |
| **Fly.io**           | PostgreSQL                  | Direct or SSH     | Distributed, edge        |
| **AWS RDS**          | PostgreSQL/MySQL/SQL Server | Direct or SSH     | Enterprise features      |
| **Azure Database**   | PostgreSQL/MySQL            | Direct or SSH     | Enterprise features      |
| **Google Cloud SQL** | PostgreSQL/MySQL            | Direct or SSH     | Enterprise features      |

### Connection Examples

```bash
# Supabase (PostgreSQL)
postgresql://postgres:[password]@db.[project].supabase.co:5432/postgres

# Neon (Serverless PostgreSQL)
postgresql://user:[password]@ep-cool-name.us-east-2.aws.neon.tech/neondb

# Railway (PostgreSQL)
postgresql://postgres:[password]@[container].railway.app:5432/railway

# PlanetScale (MySQL)
mysql://user:[password]@gateway.[planetScaleEndpoint].us-east-1.psdb.cloud/dbname

# Local Docker
postgresql://postgres:password@localhost:5432/mydb
mysql://root:password@localhost:3306/mydb
```

### Implementation Notes

**Supabase:**

- Uses standard PostgreSQL wire protocol
- Add Supabase-specific detection: `pg_extension 'supabase_vault'`
- Branching feature requires connection string updates

**Neon:**

- Serverless PostgreSQL with auto-scaling
- Detect via connection string pattern: `*.aws.neon.tech`
- Serverless driver optimizations possible (connection pooling)

**Local Docker:**

- Already supported via `docker-compose.yml`
- No code changes needed
- Works with existing SSH tunnel support for bastion hosts

**Remote (Generic):**

- SSH tunnel support in `src-tauri/src/database/ssh.rs`
- Configure via `SshTunnelConfig`
- Works with any PostgreSQL/MySQL instance

### Not a Database

**Drizzle** is a TypeScript ORM/SQL toolkit, not a database engine:

- Works **on top of** PostgreSQL, MySQL, SQLite
- This project uses **Diesel ORM** for Rust backend
- Drizzle could be used for frontend SQL features via Tauri commands
- No database provider implementation needed

---

## Future Considerations

### NoSQL Databases

The current `DatabaseProvider` trait is designed for relational databases with:

- Tables, columns, constraints, indexes, foreign keys
- SQL query interface
- Schema introspection via system catalogs

NoSQL databases would require a new abstraction:

| Database      | Type        | New Trait Needed                            |
| ------------- | ----------- | ------------------------------------------- |
| MongoDB       | Document    | `DocumentProvider` (collections, documents) |
| Redis         | Key-value   | `KeyValueProvider` (keys, values, TTLs)     |
| Elasticsearch | Search      | `SearchProvider` (indices, mappings)        |
| Cassandra     | Wide-column | `ColumnFamilyProvider` (keyspaces, tables)  |

### Hybrid Databases

Some databases support multiple APIs:

- **YugabyteDB**: YSQL (PostgreSQL) + YCQL (Cassandra)
- **CockroachDB**: SQL + experimental KV API
- **Azure Cosmos DB**: SQL API + MongoDB API + Cassandra API

These could be implemented as multiple provider types sharing backend configuration.

---

## References

- [DatabaseProvider trait source](../../src-tauri/src/database/provider.rs)
- [Existing implementations](../../src-tauri/src/database/providers/)
- [Testing guide](TESTING_DATABASE_CONNECTIONS.md)
- [Connection methods](DATABASE_CONNECTION_METHODS.md)
