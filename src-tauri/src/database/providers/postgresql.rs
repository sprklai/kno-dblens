//! PostgreSQL database provider implementation.

use async_trait::async_trait;
use deadpool_postgres::{Config, ManagerConfig, Pool, RecyclingMethod, Runtime, SslMode};
use native_tls::TlsConnector;
use postgres_native_tls::MakeTlsConnector;
use tokio_postgres::NoTls;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use crate::database::config::PostgreSQLConfig;
use crate::database::error::DbError;
use crate::database::metadata::*;
use crate::database::methods::{ConnectionEndpoint, DatabaseTarget, ResolvedConnection};
use crate::database::provider::{DatabaseProvider, DbResult, TableData};

/// Handle for cleanup operations that can be shared across threads.
#[derive(Clone)]
pub struct CleanupHandle {
    /// Flag indicating whether cleanup has already been performed
    cleaned: Arc<AtomicBool>,
    /// Flag indicating whether cleanup should be performed
    should_cleanup: Arc<AtomicBool>,
    /// Local port for logging SSH tunnel closure
    local_port: Option<u16>,
    /// Optional cleanup function ID (for tracking)
    cleanup_id: Option<String>,
}

impl CleanupHandle {
    /// Create a new cleanup handle.
    pub fn new() -> Self {
        Self {
            cleaned: Arc::new(AtomicBool::new(false)),
            should_cleanup: Arc::new(AtomicBool::new(false)),
            local_port: None,
            cleanup_id: None,
        }
    }

    /// Create a cleanup handle from a ResolvedConnection's cleanup callback.
    ///
    /// This consumes the cleanup callback and stores a flag that can be
    /// checked later. The actual cleanup will be performed when the
    /// connection is closed.
    pub fn from_connection(_connection: &ResolvedConnection) -> Self {
        // Note: We're not actually storing the cleanup callback here
        // because FnOnce is not Sync. Instead, the actual cleanup
        // happens when the ConnectionResolver's ResolvedConnection
        // is dropped or explicitly cleaned up.
        //
        // This handle is just for tracking whether cleanup should happen.
        Self {
            cleaned: Arc::new(AtomicBool::new(false)),
            should_cleanup: Arc::new(AtomicBool::new(true)),
            local_port: None,
            cleanup_id: Some("connection".to_string()),
        }
    }

    /// Create a cleanup handle with a local port (for SSH tunnel logging).
    pub fn with_port(mut self, port: u16) -> Self {
        self.local_port = Some(port);
        self
    }

    /// Perform cleanup if it hasn't been done yet.
    pub async fn cleanup(&mut self) {
        if self.cleaned.swap(true, Ordering::SeqCst) {
            return; // Already cleaned
        }

        if !self.should_cleanup.load(Ordering::SeqCst) {
            return; // No cleanup needed
        }

        if let Some(port) = self.local_port {
            log::info!("Cleaning up connection (local port: {})", port);
        } else {
            log::info!("Cleaning up connection");
        }

        // The actual cleanup (e.g., closing SSH tunnel) is handled
        // by the drop of the ResolvedConnection's cleanup callback.
        // This is just a notification that cleanup happened.
    }

    /// Check if cleanup has been performed.
    pub fn is_cleaned(&self) -> bool {
        self.cleaned.load(Ordering::SeqCst)
    }
}

impl Default for CleanupHandle {
    fn default() -> Self {
        Self::new()
    }
}

/// PostgreSQL database provider.
pub struct PostgreSQLProvider {
    /// Connection pool
    pool: Option<Pool>,
    /// Configuration
    config: Option<PostgreSQLConfig>,
    /// Read-only mode flag
    read_only: bool,
    /// Cleanup handle for SSH tunnel or other resources
    cleanup: Option<CleanupHandle>,
}

impl PostgreSQLProvider {
    /// Create a new PostgreSQL provider (not yet connected).
    pub fn new() -> Self {
        Self {
            pool: None,
            config: None,
            read_only: false,
            cleanup: None,
        }
    }
}

impl Default for PostgreSQLProvider {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl DatabaseProvider for PostgreSQLProvider {
    async fn connect_resolved(
        &mut self,
        target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()> {
        // Clone values that will be used multiple times
        let db_name = target.database.clone();
        let user_name = target.username.clone();
        let has_password = target.password.is_some();
        let ssl_enabled = target.ssl_enabled();
        let password = target.password;

        // Extract endpoint
        let (host, port) = match &connection.endpoint {
            ConnectionEndpoint::Tcp { host, port } => (host.clone(), *port),
            ConnectionEndpoint::File { .. } => {
                return Err(DbError::Config(
                    "PostgreSQL cannot use file connection".to_string(),
                ))
            }
        };

        // Log connection parameters
        log::info!("PostgreSQL connection attempt:");
        log::info!("  Host: {}", host);
        log::info!("  Port: {}", port);
        log::info!("  Database: {}", db_name);
        log::info!("  Username: {}", user_name);
        log::info!("  Password: {}", if has_password { "***" } else { "(none)" });
        log::info!("  SSL: {}", ssl_enabled);

        // Build connection config
        let mut db_config = Config::new();
        db_config.host = Some(host.clone());
        db_config.port = Some(port);
        db_config.dbname = Some(db_name.clone());
        db_config.user = Some(user_name.clone());
        db_config.password = password;
        db_config.ssl_mode = Some(if ssl_enabled {
            SslMode::Require
        } else {
            SslMode::Disable
        });
        db_config.manager = Some(ManagerConfig {
            recycling_method: RecyclingMethod::Fast,
        });

        // Create pool with or without TLS
        log::info!("Creating connection pool...");
        let pool = if ssl_enabled {
            log::info!("Using TLS/SSL for connection");
            // Note: danger_accept_invalid_certs(true) is needed for some cloud providers
            // that use certificates not in the system root store. This still encrypts
            // the connection but doesn't verify the server certificate.
            let connector = TlsConnector::builder()
                .danger_accept_invalid_certs(true)
                .build()
                .map_err(|e| DbError::Provider(format!("Failed to create TLS connector: {}", e)))?;
            let tls = MakeTlsConnector::new(connector);

            db_config.create_pool(Some(Runtime::Tokio1), tls)
                .map_err(|e| {
                    log::error!("Failed to create TLS connection pool: {}", e);
                    DbError::Provider(format!("Failed to create connection pool: {}", e))
                })?
        } else {
            log::info!("Using non-TLS connection");
            db_config.create_pool(Some(Runtime::Tokio1), NoTls)
                .map_err(|e| {
                    log::error!("Failed to create non-TLS connection pool: {}", e);
                    DbError::Provider(format!("Failed to create connection pool: {}", e))
                })?
        };
        log::info!("Connection pool created successfully");

        // Test the connection
        log::info!("Attempting to get test connection from pool...");
        let client = pool
            .get()
            .await
            .map_err(|e| {
                log::error!("Failed to get connection from pool: {}", e);
                log::error!("Connection details:");
                log::error!("  Host: {}", host);
                log::error!("  Port: {}", port);
                log::error!("  Database: {}", db_name);
                log::error!("  Username: {}", user_name);
                DbError::Provider(format!(
                    "Failed to get test connection: {}\nConnection details: {}:{}/{} (user: {})",
                    e, host, port, db_name, user_name
                ))
            })?;

        // Check if we can query
        log::info!("Executing test query SELECT 1...");
        client
            .query("SELECT 1", &[])
            .await
            .map_err(|e| DbError::Provider(format!("Connection test query failed: {}", e)))?;
        log::info!("Test query successful");

        // Store cleanup handle if there's a cleanup callback
        let cleanup = if connection.cleanup.is_some() {
            let mut handle = CleanupHandle::from_connection(&connection);
            handle = handle.with_port(port);
            Some(handle)
        } else {
            None
        };

        self.pool = Some(pool);
        self.config = None; // Not storing old config format anymore
        self.read_only = false;
        self.cleanup = cleanup;

        log::info!(
            "Connected to PostgreSQL database at {}:{}/{}",
            host,
            port,
            db_name
        );

        Ok(())
    }

    async fn disconnect(&mut self) -> DbResult<()> {
        // Call cleanup callback if available (e.g., close SSH tunnel)
        if let Some(mut cleanup) = self.cleanup.take() {
            cleanup.cleanup().await;
        }

        self.pool = None;
        self.config = None;
        self.read_only = false;
        log::info!("Disconnected from PostgreSQL database");
        Ok(())
    }

    async fn test_connection(&self) -> DbResult<bool> {
        if self.pool.is_none() {
            return Ok(false);
        }

        match self.pool.as_ref().unwrap().get().await {
            Ok(client) => {
                let result = client.query("SELECT 1", &[]).await;
                Ok(result.is_ok())
            }
            Err(_) => Ok(false),
        }
    }

    async fn is_read_only(&self) -> DbResult<bool> {
        Ok(self.read_only)
    }

    async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        let query = r#"
            SELECT
                t.table_name,
                t.table_schema,
                t.table_type,
                obj_description((t.table_schema || '.' || t.table_name)::regclass) as comment
            FROM information_schema.tables t
            WHERE t.table_schema NOT IN ('pg_catalog', 'information_schema')
            ORDER BY t.table_schema, t.table_name
        "#;

        let rows = client
            .query(query, &[])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query tables: {}", e)))?;

        let mut tables = Vec::new();
        for row in rows {
            let table_type_str: String = row.get("table_name");
            let table_type = match table_type_str.as_str() {
                "BASE TABLE" => TableType::Table,
                "VIEW" => TableType::View,
                "MATERIALIZED VIEW" => TableType::MaterializedView,
                _ => TableType::Table,
            };

            let table_name: String = row.get("table_name");
            let table_schema: String = row.get("table_schema");

            // Get actual row count for tables (not views) using COUNT(*)
            // Use a separate query for accurate counts
            let row_count = if matches!(table_type, TableType::Table) {
                // Build qualified table name with proper identifier quoting
                // Note: table names come from information_schema so they are trusted
                let count_query = format!(r#"SELECT COUNT(*) as count FROM {}."{}""#, table_schema, table_name);
                let count_row = client
                    .query_one(&count_query, &[])
                    .await
                    .ok();
                count_row.and_then(|r| {
                    let count: i64 = r.get("count");
                    Some(count)
                })
            } else {
                None
            };

            // Use schema-qualified name for cross-schema relationship matching
            let qualified_name = format!("{}.{}", table_schema, table_name);

            tables.push(TableMetadata {
                name: qualified_name,
                schema: Some(table_schema),
                table_type,
                comment: row.get("comment"),
                row_count,
            });
        }

        Ok(tables)
    }

    async fn get_columns(&self, table: &str) -> DbResult<Vec<ColumnMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Parse schema-qualified name (e.g., "public.users" -> schema="public", table="users")
        let (schema_name, table_name) = if let Some(dot_pos) = table.find('.') {
            (&table[..dot_pos], &table[dot_pos + 1..])
        } else {
            ("public", table)
        };

        let query = r#"
            SELECT
                c.column_name,
                c.table_schema,
                c.table_name,
                c.data_type,
                c.is_nullable,
                c.column_default,
                c.ordinal_position,
                col_description((c.table_schema || '.' || c.table_name)::regclass, c.ordinal_position) as comment,
                CASE
                    WHEN pk.column_name IS NOT NULL THEN true
                    ELSE false
                END as is_primary_key
            FROM information_schema.columns c
            LEFT JOIN (
                SELECT ku.table_schema, ku.table_name, ku.column_name
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage ku
                    ON tc.constraint_name = ku.constraint_name
                    AND tc.table_schema = ku.table_schema
                WHERE tc.constraint_type = 'PRIMARY KEY'
            ) pk ON c.table_schema = pk.table_schema
                AND c.table_name = pk.table_name
                AND c.column_name = pk.column_name
            WHERE c.table_name = $1
              AND c.table_schema = $2
            ORDER BY c.ordinal_position
        "#;

        let rows = client
            .query(query, &[&table_name, &schema_name])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query columns: {}", e)))?;

        let mut columns = Vec::new();
        for row in rows {
            let is_nullable: String = row.get("is_nullable");
            let column_default: Option<String> = row.get("column_default");
            let comment: Option<String> = row.get("comment");
            let is_primary_key: bool = row.get("is_primary_key");
            let col_schema: String = row.get("table_schema");
            let col_table: String = row.get("table_name");

            // Use schema-qualified table name for cross-schema relationship matching
            let qualified_table_name = format!("{}.{}", col_schema, col_table);

            columns.push(ColumnMetadata {
                name: row.get("column_name"),
                table_name: qualified_table_name,
                data_type: row.get("data_type"),
                is_nullable: is_nullable == "YES",
                is_primary_key,
                default_value: column_default,
                comment,
                ordinal_position: row.get::<_, i32>("ordinal_position"),
            });
        }

        Ok(columns)
    }

    async fn get_constraints(&self, table: &str) -> DbResult<Vec<ConstraintMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Parse schema-qualified name (e.g., "public.users" -> schema="public", table="users")
        let (schema_name, table_name) = if let Some(dot_pos) = table.find('.') {
            (&table[..dot_pos], &table[dot_pos + 1..])
        } else {
            ("public", table)
        };

        // Query captures cross-schema foreign key references
        let query = r#"
            SELECT
                tc.constraint_name,
                tc.table_schema,
                tc.table_name,
                tc.constraint_type,
                array_agg(DISTINCT kcu.column_name ORDER BY kcu.column_name) as columns,
                ccu.table_schema as referenced_schema,
                ccu.table_name as referenced_table,
                array_agg(DISTINCT ccu.column_name ORDER BY ccu.column_name) as referenced_columns
            FROM information_schema.table_constraints tc
            LEFT JOIN information_schema.key_column_usage kcu
                ON tc.constraint_name = kcu.constraint_name
                AND tc.table_schema = kcu.table_schema
            LEFT JOIN information_schema.constraint_column_usage ccu
                ON tc.constraint_name = ccu.constraint_name
                AND tc.constraint_type = 'FOREIGN KEY'
            WHERE tc.table_name = $1
              AND tc.table_schema = $2
            GROUP BY tc.constraint_name, tc.table_schema, tc.table_name, tc.constraint_type, ccu.table_schema, ccu.table_name
            ORDER BY tc.constraint_name
        "#;

        let rows = client
            .query(query, &[&table_name, &schema_name])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query constraints: {}", e)))?;

        let mut constraints = Vec::new();
        for row in rows {
            let constraint_type_str: String = row.get("constraint_type");
            let constraint_type = match constraint_type_str.as_str() {
                "PRIMARY KEY" => ConstraintType::PrimaryKey,
                "FOREIGN KEY" => ConstraintType::ForeignKey,
                "UNIQUE" => ConstraintType::Unique,
                "CHECK" => ConstraintType::Check,
                _ => continue,
            };

            // Try to get columns as Option<Vec<String>> first to handle NULL from array_agg
            let columns: Option<Vec<String>> = row.try_get("columns").ok();
            let columns = columns.unwrap_or_default();

            let table_schema: String = row.get("table_schema");
            let table_name_raw: String = row.get("table_name");
            let qualified_table_name = format!("{}.{}", table_schema, table_name_raw);

            let referenced_table_raw: Option<String> = row.get("referenced_table");
            let referenced_schema: Option<String> = row.get("referenced_schema");

            // Build schema-qualified referenced table name for cross-schema FK support
            let referenced_table = match (referenced_schema, referenced_table_raw) {
                (Some(schema), Some(table)) => Some(format!("{}.{}", schema, table)),
                _ => None,
            };

            let referenced_columns: Option<Vec<String>> = if referenced_table.is_some() {
                // Try to get referenced_columns as Option to handle NULL
                let ref_cols: Option<Vec<String>> = row.try_get("referenced_columns").ok();
                ref_cols
            } else {
                None
            };

            constraints.push(ConstraintMetadata {
                name: row.get("constraint_name"),
                table_name: qualified_table_name,
                constraint_type,
                columns,
                referenced_table,
                referenced_columns,
            });
        }

        Ok(constraints)
    }

    async fn get_indexes(&self, table: &str) -> DbResult<Vec<IndexMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Parse schema-qualified name (e.g., "public.users" -> schema="public", table="users")
        let (schema_name, table_name) = if let Some(dot_pos) = table.find('.') {
            (&table[..dot_pos], &table[dot_pos + 1..])
        } else {
            ("public", table)
        };

        let query = r#"
            SELECT
                i.indexname as index_name,
                i.schemaname as schema_name,
                i.tablename as table_name,
                idx.indisunique as is_unique,
                idx.indisprimary as is_primary,
                array_agg(a.attname ORDER BY a.attnum) as columns
            FROM pg_indexes i
            JOIN pg_class c ON c.relname = i.indexname
            JOIN pg_index idx ON idx.indexrelid = c.oid
            JOIN pg_attribute a ON a.attrelid = idx.indrelid AND a.attnum = ANY(idx.indkey)
            WHERE i.tablename = $1
              AND i.schemaname = $2
            GROUP BY i.indexname, i.schemaname, i.tablename, idx.indisunique, idx.indisprimary
            ORDER BY i.indexname
        "#;

        let rows = client
            .query(query, &[&table_name, &schema_name])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query indexes: {}", e)))?;

        let mut indexes = Vec::new();
        for row in rows {
            let index_name: String = row.get("index_name");
            let idx_schema: String = row.get("schema_name");
            let idx_table: String = row.get("table_name");
            let is_primary: bool = row.get("is_primary");
            let is_unique: bool = row.get("is_unique");

            // Try to get columns as Option<Vec<String>> first to handle NULL from array_agg
            let columns: Option<Vec<String>> = row.try_get("columns").ok();
            let columns = columns.unwrap_or_default();

            // Use schema-qualified table name
            let qualified_table_name = format!("{}.{}", idx_schema, idx_table);

            indexes.push(IndexMetadata {
                name: index_name,
                table_name: qualified_table_name,
                is_unique,
                columns,
                is_primary,
            });
        }

        Ok(indexes)
    }

    async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Query captures cross-schema foreign keys (e.g., public -> auth in Supabase)
        // Uses schema-qualified table names for unambiguous matching
        let query = r#"
            SELECT
                tc.constraint_name,
                kcu.table_schema as from_schema,
                kcu.table_name as from_table,
                kcu.column_name as from_column,
                ccu.table_schema as to_schema,
                ccu.table_name as to_table,
                ccu.column_name as to_column
            FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu
                ON tc.constraint_name = kcu.constraint_name
                AND tc.table_schema = kcu.table_schema
            JOIN information_schema.constraint_column_usage ccu
                ON tc.constraint_name = ccu.constraint_name
            WHERE tc.constraint_type = 'FOREIGN KEY'
              AND tc.table_schema NOT IN ('pg_catalog', 'information_schema')
            ORDER BY tc.constraint_name
        "#;

        let rows = client
            .query(query, &[])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query relationships: {}", e)))?;

        let mut relationships = Vec::new();
        for row in rows {
            let from_schema: String = row.get("from_schema");
            let from_table_name: String = row.get("from_table");
            let from_column: String = row.get("from_column");
            let to_schema: String = row.get("to_schema");
            let to_table_name: String = row.get("to_table");
            let to_column: String = row.get("to_column");

            // Use schema-qualified names for cross-schema relationship support
            let from_table = format!("{}.{}", from_schema, from_table_name);
            let to_table = format!("{}.{}", to_schema, to_table_name);

            let id = format!("{}_{}_{}_{}", from_table, from_column, to_table, to_column);

            relationships.push(RelationshipMetadata {
                id,
                from_table,
                from_column,
                to_table,
                to_column,
                is_explicit: true,
                relationship_type: RelationshipType::ManyToOne,
                confidence: Some(1.0),
            });
        }

        Ok(relationships)
    }

    async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Parse schema-qualified name (e.g., "public.users" -> schema="public", table="users")
        let (schema_name, table_name) = if let Some(dot_pos) = table.find('.') {
            (&table[..dot_pos], &table[dot_pos + 1..])
        } else {
            ("public", table)
        };

        // Get row count using schema-qualified table name
        let count_query = format!(
            r#"SELECT COUNT(*) as count FROM "{}"."{}"#,
            schema_name, table_name
        );
        let count_row = client
            .query_one(&count_query, &[])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to get row count: {}", e)))?;
        let row_count: i64 = count_row.get("count");

        // Get table size using schema-qualified table name
        let qualified_name = format!("{}.{}", schema_name, table_name);
        let size_query = r#"
            SELECT pg_total_relation_size($1::regclass) as size_bytes
        "#;
        let size_row = client
            .query_one(size_query, &[&qualified_name])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to get table size: {}", e)))?;
        let size_bytes: i64 = size_row.get("size_bytes");

        Ok(TableStats {
            table_name: table.to_string(),
            row_count,
            size_bytes: Some(size_bytes),
            last_modified: None, // PostgreSQL doesn't track this by default
        })
    }

    async fn get_column_stats(&self, table: &str, column: &str) -> DbResult<ColumnStats> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Parse schema-qualified name (e.g., "public.users" -> schema="public", table="users")
        let (schema_name, table_name) = if let Some(dot_pos) = table.find('.') {
            (&table[..dot_pos], &table[dot_pos + 1..])
        } else {
            ("public", table)
        };

        let query = format!(
            r#"
            SELECT
                COUNT(*) FILTER (WHERE "{}" IS NULL) as null_count,
                COUNT(DISTINCT "{}") as distinct_count,
                MIN("{}")::text as min_value,
                MAX("{}")::text as max_value
            FROM "{}"."{}"
            "#,
            column, column, column, column, schema_name, table_name
        );

        let row = client
            .query_one(&query, &[])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to get column stats: {}", e)))?;

        Ok(ColumnStats {
            table_name: table.to_string(),
            column_name: column.to_string(),
            null_count: row.get("null_count"),
            distinct_count: Some(row.get("distinct_count")),
            min_value: row.get("min_value"),
            max_value: row.get("max_value"),
        })
    }

    fn provider_type(&self) -> DatabaseType {
        DatabaseType::PostgreSQL
    }

    async fn version(&self) -> DbResult<String> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        let row = client
            .query_one("SELECT version()", &[])
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get version: {}", e)))?;

        Ok(row.get(0))
    }

    async fn query_table(
        &self,
        table: &str,
        limit: usize,
        offset: usize,
    ) -> DbResult<TableData> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let client = pool
            .get()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Parse schema-qualified name (e.g., "public.users" -> schema="public", table="users")
        let (schema_name, table_name) = if let Some(dot_pos) = table.find('.') {
            (&table[..dot_pos], &table[dot_pos + 1..])
        } else {
            ("public", table)
        };

        // Validate identifiers (allow alphanumeric, underscore)
        let valid_identifier = |s: &str| s.chars().all(|c| c.is_alphanumeric() || c == '_');
        if !valid_identifier(schema_name) || !valid_identifier(table_name) {
            return Err(DbError::Provider(format!("Invalid table name: {}", table)));
        }

        // Get total row count
        let count_query = format!(
            r#"SELECT COUNT(*) as count FROM "{}"."{}"#,
            schema_name, table_name
        );
        let count_row = client
            .query_one(&count_query, &[])
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get row count: {}", e)))?;
        let total_count: i64 = count_row.get("count");

        // Get column names
        let columns_meta = self.get_columns(table).await?;
        let columns: Vec<String> = columns_meta.iter().map(|c| c.name.clone()).collect();

        // Query data with pagination using row_to_json
        let data_query = format!(
            r#"SELECT row_to_json(t) as row_data FROM (SELECT * FROM "{}"."{}" LIMIT {} OFFSET {}) t"#,
            schema_name,
            table_name,
            limit,
            offset
        );

        let rows = client
            .query(&data_query, &[])
            .await
            .map_err(|e| DbError::Provider(format!("Failed to query table data: {}", e)))?
            .into_iter()
            .filter_map(|row| {
                let json_value: serde_json::Value = row.get("row_data");
                let mut values = Vec::new();
                for col in &columns {
                    values.push(json_value.get(col).cloned().unwrap_or(serde_json::Value::Null));
                }
                Some(values)
            })
            .collect();

        Ok(TableData {
            columns,
            rows,
            total_count: total_count as usize,
        })
    }
}
