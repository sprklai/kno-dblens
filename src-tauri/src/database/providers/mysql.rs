//! MySQL database provider implementation.

use async_trait::async_trait;
use mysql_async::prelude::*;
use mysql_async::{Opts, Pool as MySqlPool, Row};

use crate::database::config::{ConnectionConfig, MySQLConfig};
use crate::database::error::DbError;
use crate::database::metadata::*;
use crate::database::methods::{ConnectionEndpoint, DatabaseTarget, ResolvedConnection};
use crate::database::provider::{DatabaseProvider, DbResult, TableData};
use crate::database::ssh::SshTunnelService;

/// Cleanup handle for MySQL connections (reused from PostgreSQL).
pub type CleanupHandle = crate::database::providers::postgresql::CleanupHandle;

/// MySQL database provider.
pub struct MySQLProvider {
    /// Connection pool
    pool: Option<MySqlPool>,
    /// Configuration
    config: Option<MySQLConfig>,
    /// Read-only mode flag
    read_only: bool,
    /// Cleanup handle for SSH tunnel or other resources
    cleanup: Option<CleanupHandle>,
}

impl MySQLProvider {
    /// Create a new MySQL provider (not yet connected).
    pub fn new() -> Self {
        Self {
            pool: None,
            config: None,
            read_only: false,
            cleanup: None,
        }
    }
}

impl Default for MySQLProvider {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl DatabaseProvider for MySQLProvider {
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()> {
        let mysql_config = match config {
            ConnectionConfig::MySQL(cfg) => cfg,
            _ => {
                return Err(DbError::Config(
                    "Invalid configuration type for MySQL provider".to_string(),
                ));
            }
        };

        // Log connection parameters
        log::info!("MySQL connection attempt:");
        log::info!("  Host: {}", mysql_config.host);
        log::info!("  Port: {}", mysql_config.port);
        log::info!("  Database: {}", mysql_config.database);
        log::info!("  Username: {}", mysql_config.username);
        log::info!("  Password: {}", if mysql_config.password.is_some() { "***" } else { "(none)" });
        log::info!("  SSL: {}", mysql_config.use_ssl);
        log::info!("  SSH Tunnel: {}", mysql_config.ssh_tunnel.is_some());

        // Establish SSH tunnel if configured
        let (effective_host, effective_port, tunnel) =
            if let Some(ssh_config) = &mysql_config.ssh_tunnel {
                log::info!("Establishing SSH tunnel for MySQL connection");
                let tunnel = SshTunnelService::establish_tunnel(
                    ssh_config,
                    &mysql_config.host,
                    mysql_config.port,
                )
                .await?;

                let local_port = tunnel.local_port();
                log::info!(
                    "SSH tunnel established, using local port {}",
                    local_port
                );
                ("127.0.0.1".to_string(), local_port, Some(tunnel))
            } else {
                (mysql_config.host.clone(), mysql_config.port, None)
            };

        // Log effective connection parameters (after SSH tunnel resolution)
        log::info!("Effective connection parameters:");
        log::info!("  Effective Host: {}", effective_host);
        log::info!("  Effective Port: {}", effective_port);

        // Build connection URL
        let mut url = format!(
            "mysql://{}:{}@{}:{}/{}",
            mysql_config.username,
            mysql_config.password.as_deref().unwrap_or(""),
            effective_host,
            effective_port,
            mysql_config.database
        );

        // Configure SSL - mysql_async uses require_ssl parameter
        if mysql_config.use_ssl {
            log::info!("Using TLS/SSL for connection");
            url.push_str("?require_ssl=true");
        } else {
            log::info!("Using non-TLS connection");
            // Don't add require_ssl parameter (defaults to false)
        }

        let opts = Opts::from_url(&url)
            .map_err(|e| DbError::Provider(format!("Failed to parse MySQL connection URL: {}", e)))?;

        // Create connection pool
        log::info!("Creating connection pool...");
        let pool = MySqlPool::new(opts);

        // Test the connection
        log::info!("Attempting to get test connection from pool...");
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| {
                log::error!("Failed to get connection from pool: {}", e);
                log::error!("Connection details:");
                log::error!("  Host: {}", effective_host);
                log::error!("  Port: {}", effective_port);
                log::error!("  Database: {}", mysql_config.database);
                log::error!("  Username: {}", mysql_config.username);
                DbError::Provider(format!(
                    "Failed to get test connection: {}\nConnection details: {}:{}/{} (user: {})",
                    e, effective_host, effective_port, mysql_config.database, mysql_config.username
                ))
            })?;

        // Check if we can query
        log::info!("Executing test query SELECT 1...");
        let result: Vec<u8> = conn.query("SELECT 1").await
            .map_err(|e| DbError::Provider(format!("Connection test query failed: {}", e)))?;

        if !result.contains(&1) {
            return Err(DbError::Provider("Connection test returned unexpected result".to_string()));
        }
        log::info!("Test query successful");

        self.pool = Some(pool);
        self.config = Some(mysql_config.clone());
        self.read_only = false;

        // Store cleanup handle if there's a tunnel
        self.cleanup = if tunnel.is_some() {
            let mut handle = CleanupHandle::new();
            if let Some(t) = &tunnel {
                handle = handle.with_port(t.local_port());
            }
            Some(handle)
        } else {
            None
        };

        if self.cleanup.is_some() {
            log::info!(
                "Connected to MySQL database at {}:{}/{} via SSH tunnel",
                mysql_config.host,
                mysql_config.port,
                mysql_config.database
            );
        } else {
            log::info!(
                "Connected to MySQL database at {}:{}/{}",
                mysql_config.host,
                mysql_config.port,
                mysql_config.database
            );
        }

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
        log::info!("Disconnected from MySQL database");
        Ok(())
    }

    async fn connect_resolved(
        &mut self,
        target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()> {
        // Extract endpoint
        let (host, port) = match &connection.endpoint {
            ConnectionEndpoint::Tcp { host, port } => (host.clone(), *port),
            ConnectionEndpoint::File { .. } => {
                return Err(DbError::Config(
                    "MySQL cannot use file connection".to_string(),
                ))
            }
        };

        // Log connection parameters
        log::info!("MySQL connection attempt:");
        log::info!("  Host: {}", host);
        log::info!("  Port: {}", port);
        log::info!("  Database: {}", target.database);
        log::info!("  Username: {}", target.username);
        log::info!("  Password: {}", if target.password.is_some() { "***" } else { "(none)" });
        log::info!("  SSL: {}", target.ssl_enabled());

        // Build connection URL
        let mut url = format!(
            "mysql://{}:{}@{}:{}/{}",
            target.username,
            target.password.as_deref().unwrap_or(""),
            host,
            port,
            target.database
        );

        if target.ssl_enabled() {
            url.push_str("?ssl-mode=require");
        }

        // Create pool
        let opts = Opts::from_url(&url)
            .map_err(|e| DbError::Provider(format!("Invalid connection URL: {}", e)))?;

        let pool = MySqlPool::new(opts);

        // Test connection
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        let result: Option<Vec<u8>> = conn.query("SELECT 1").await.ok();
        if !result.iter().any(|v| v.contains(&1)) {
            return Err(DbError::Provider("Connection test returned unexpected result".to_string()));
        }

        self.pool = Some(pool);
        self.config = None; // Not storing old config format anymore
        self.read_only = false;
        self.cleanup = if connection.cleanup.is_some() {
            let mut handle = CleanupHandle::from_connection(&connection);
            handle = handle.with_port(port);
            Some(handle)
        } else {
            None
        };

        log::info!(
            "Connected to MySQL database at {}:{}/{}",
            host,
            port,
            target.database
        );

        Ok(())
    }

    async fn test_connection(&self) -> DbResult<bool> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;

        match pool.get_conn().await {
            Ok(mut conn) => {
                let result: Option<Vec<u8>> = conn.query("SELECT 1").await.ok();
                Ok(result.iter().any(|v| v.contains(&1)))
            }
            Err(_) => Ok(false),
        }
    }

    async fn is_read_only(&self) -> DbResult<bool> {
        Ok(self.read_only)
    }

    async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Get the current database name from config
        let database_name = self.config.as_ref()
            .map(|c| c.database.as_str())
            .unwrap_or("testdb");

        let database_escaped = database_name.replace('`', "``");
        // Use TABLE_ROWS from information_schema for estimated row counts
        // This is instant compared to COUNT(*) which can block for minutes on large tables
        let query = format!(r#"
            SELECT
                TABLE_NAME as table_name,
                TABLE_SCHEMA as table_schema,
                TABLE_TYPE as table_type,
                TABLE_COMMENT as comment,
                TABLE_ROWS as estimated_rows
            FROM information_schema.TABLES
            WHERE TABLE_SCHEMA = '{}'
            ORDER BY TABLE_SCHEMA, TABLE_NAME
        "#, database_escaped);

        let rows: Vec<Row> = conn
            .query(query)
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query tables: {}", e)))?;

        let mut tables = Vec::new();
        for row in rows {
            let table_type_str: String = row.get("table_type").unwrap();
            let table_type = match table_type_str.as_str() {
                "BASE TABLE" => TableType::Table,
                "VIEW" => TableType::View,
                _ => TableType::Table,
            };

            let table_name: String = row.get("table_name").unwrap();
            let table_schema: String = row.get("table_schema").unwrap();

            // Use estimated row count from information_schema.TABLES (instant)
            // Note: TABLE_ROWS is an estimate for InnoDB tables, but it's fast
            // and good enough for display purposes. For exact counts, use get_table_stats().
            let row_count: Option<i64> = if matches!(table_type, TableType::Table) {
                row.get::<Option<u64>, _>("estimated_rows")
                    .unwrap_or(None)
                    .map(|c| c as i64)
            } else {
                None
            };

            tables.push(TableMetadata {
                name: table_name,
                schema: Some(table_schema),
                table_type,
                comment: row.get::<Option<String>, _>("comment").unwrap_or(None),
                row_count,
            });
        }

        Ok(tables)
    }

    async fn get_columns(&self, table: &str) -> DbResult<Vec<ColumnMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Get the current database name from config
        let database_name = self.config.as_ref()
            .map(|c| c.database.as_str())
            .unwrap_or("testdb");

        // Note: Using format! for table name - table names should be validated before use
        let table_escaped = table.replace('`', "``");
        let database_escaped = database_name.replace('`', "``");
        let query = format!(r#"
            SELECT
                COLUMN_NAME as column_name,
                TABLE_NAME as table_name,
                DATA_TYPE as data_type,
                IS_NULLABLE as is_nullable,
                COLUMN_DEFAULT as column_default,
                ORDINAL_POSITION as ordinal_position,
                COLUMN_COMMENT as comment,
                COLUMN_KEY as column_key
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = '{}'
              AND TABLE_NAME = '{}'
            ORDER BY ORDINAL_POSITION
        "#, database_escaped, table_escaped);

        let rows: Vec<Row> = conn
            .query(query)
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query columns: {}", e)))?;

        let mut columns = Vec::new();
        for row in rows {
            // IS_NULLABLE and COLUMN_KEY can be NULL in some edge cases
            // Use explicit Option<String> extraction to handle NULL values properly
            let is_nullable: Option<String> = row.get::<Option<String>, _>("is_nullable").flatten();
            let column_key: Option<String> = row.get::<Option<String>, _>("column_key").flatten();

            // Get nullable fields - use flatten() to properly handle NULL
            let default_value: Option<String> = row
                .get::<Option<String>, _>("column_default")
                .flatten();
            let comment: Option<String> = row
                .get::<Option<String>, _>("comment")
                .flatten();

            columns.push(ColumnMetadata {
                name: row.get("column_name").unwrap(),
                table_name: row.get("table_name").unwrap(),
                data_type: row.get("data_type").unwrap(),
                is_nullable: is_nullable.as_deref() == Some("YES"),
                is_primary_key: column_key.as_deref() == Some("PRI"),
                default_value,
                comment,
                ordinal_position: row.get::<u32, _>("ordinal_position").unwrap() as i32,
            });
        }

        Ok(columns)
    }

    async fn get_constraints(&self, table: &str) -> DbResult<Vec<ConstraintMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Get the current database name from config
        let database_name = self.config.as_ref()
            .map(|c| c.database.as_str())
            .unwrap_or("testdb");

        let table_escaped = table.replace('`', "``");
        let database_escaped = database_name.replace('`', "``");
        let query = format!(r#"
            SELECT
                k.CONSTRAINT_NAME as constraint_name,
                k.TABLE_NAME as table_name,
                CASE
                    WHEN c.CONSTRAINT_TYPE = 'PRIMARY KEY' THEN 'PRIMARY KEY'
                    WHEN c.CONSTRAINT_TYPE = 'FOREIGN KEY' THEN 'FOREIGN KEY'
                    WHEN c.CONSTRAINT_TYPE = 'UNIQUE' THEN 'UNIQUE'
                    ELSE 'CHECK'
                END as constraint_type,
                GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION) as columns,
                k.REFERENCED_TABLE_NAME as referenced_table,
                GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION) as referenced_columns
            FROM information_schema.KEY_COLUMN_USAGE k
            LEFT JOIN information_schema.TABLE_CONSTRAINTS c
                ON k.CONSTRAINT_NAME = c.CONSTRAINT_NAME
                AND k.TABLE_SCHEMA = c.TABLE_SCHEMA
            WHERE k.TABLE_SCHEMA = '{}'
              AND k.TABLE_NAME = '{}'
                AND k.CONSTRAINT_NAME IS NOT NULL
            GROUP BY k.CONSTRAINT_NAME, k.TABLE_NAME, c.CONSTRAINT_TYPE, k.REFERENCED_TABLE_NAME
            ORDER BY k.CONSTRAINT_NAME
        "#, database_escaped, table_escaped);

        let rows: Vec<Row> = conn
            .query(query)
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query constraints: {}", e)))?;

        let mut constraints = Vec::new();
        for row in rows {
            // Use explicit Option<String> to handle NULL values from LEFT JOIN
            let constraint_type_str: Option<String> = row.get::<Option<String>, _>("constraint_type").flatten();
            let constraint_type = match constraint_type_str.as_deref() {
                Some("PRIMARY KEY") => ConstraintType::PrimaryKey,
                Some("FOREIGN KEY") => ConstraintType::ForeignKey,
                Some("UNIQUE") => ConstraintType::Unique,
                _ => continue,
            };

            // GROUP_CONCAT can return NULL for empty groups
            let columns: Option<String> = row.get::<Option<String>, _>("columns").flatten();
            let columns = columns.map(|s| s.split(',').map(|s| s.to_string()).collect()).unwrap_or_default();

            // These can be NULL for non-FK constraints
            let referenced_table: Option<String> = row.get::<Option<String>, _>("referenced_table").flatten();
            let referenced_columns: Option<String> = row.get::<Option<String>, _>("referenced_columns").flatten();
            let referenced_columns = if referenced_table.is_some() {
                referenced_columns.map(|s| s.split(',').map(|s| s.to_string()).collect())
            } else {
                None
            };

            constraints.push(ConstraintMetadata {
                name: row.get("constraint_name").unwrap(),
                table_name: row.get("table_name").unwrap(),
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
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Get the current database name from config
        let database_name = self.config.as_ref()
            .map(|c| c.database.as_str())
            .unwrap_or("testdb");

        let table_escaped = table.replace('`', "``");
        let database_escaped = database_name.replace('`', "``");
        let query = format!(r#"
            SELECT
                INDEX_NAME as index_name,
                TABLE_NAME as table_name,
                NOT NON_UNIQUE as is_unique,
                GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) as columns
            FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = '{}'
              AND TABLE_NAME = '{}'
            GROUP BY INDEX_NAME, TABLE_NAME, NON_UNIQUE
            ORDER BY INDEX_NAME
        "#, database_escaped, table_escaped);

        let rows: Vec<Row> = conn
            .query(query)
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query indexes: {}", e)))?;

        let mut indexes = Vec::new();
        for row in rows {
            // GROUP_CONCAT can return NULL for empty groups
            let columns: Option<String> = row.get::<Option<String>, _>("columns").flatten();
            let columns = columns.map(|s| s.split(',').map(|s| s.to_string()).collect()).unwrap_or_default();

            let index_name: String = row.get("index_name").unwrap();
            let is_primary = index_name == "PRIMARY";

            // is_unique is derived from NOT NON_UNIQUE, handle as Option<i64> to avoid NULL conversion issues
            let is_unique: bool = row.get::<Option<i64>, _>("is_unique")
                .flatten()
                .map(|v| v != 0)
                .unwrap_or(false);

            indexes.push(IndexMetadata {
                name: index_name,
                table_name: row.get("table_name").unwrap(),
                is_unique,
                columns,
                is_primary,
            });
        }

        Ok(indexes)
    }

    async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        let query = r#"
            SELECT
                CONSTRAINT_NAME as constraint_name,
                TABLE_NAME as from_table,
                COLUMN_NAME as from_column,
                REFERENCED_TABLE_NAME as to_table,
                REFERENCED_COLUMN_NAME as to_column
            FROM information_schema.KEY_COLUMN_USAGE
            WHERE REFERENCED_TABLE_NAME IS NOT NULL
            ORDER BY CONSTRAINT_NAME
        "#;

        let rows: Vec<Row> = conn
            .query(query)
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query relationships: {}", e)))?;

        let mut relationships = Vec::new();
        for row in rows {
            let from_table: String = row.get("from_table").unwrap();
            let from_column: String = row.get("from_column").unwrap();
            let to_table: String = row.get("to_table").unwrap();
            let to_column: String = row.get("to_column").unwrap();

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
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Get the current database name from config
        let database_name = self.config.as_ref()
            .map(|c| c.database.as_str())
            .unwrap_or("testdb");

        let table_escaped = table.replace('\'', "''");
        let database_escaped = database_name.replace('\'', "''");

        // Use information_schema for both row count (estimate) and table size
        // This is instant compared to COUNT(*) which blocks on large tables
        let stats_query = format!(
            "SELECT TABLE_ROWS as estimated_rows, (DATA_LENGTH + INDEX_LENGTH) as size_bytes \
             FROM information_schema.TABLES \
             WHERE TABLE_SCHEMA = '{}' AND TABLE_NAME = '{}'",
            database_escaped, table_escaped
        );

        let rows: Vec<Row> = conn
            .query(stats_query)
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to get table stats: {}", e)))?;

        let (row_count, size_bytes) = if let Some(row) = rows.into_iter().next() {
            // Handle NULL values properly - TABLE_ROWS and size can be NULL
            // Use explicit Option<u64> type to handle MySQL NULL values
            let estimated_rows: Option<u64> = row.get::<Option<u64>, _>("estimated_rows")
                .unwrap_or(None);
            let size: Option<u64> = row.get::<Option<u64>, _>("size_bytes")
                .unwrap_or(None);
            (estimated_rows, size)
        } else {
            (None, None)
        };

        Ok(TableStats {
            table_name: table.to_string(),
            row_count: row_count.unwrap_or(0) as i64,
            size_bytes: size_bytes.map(|s| s as i64),
            last_modified: None, // MySQL doesn't easily expose this
        })
    }

    async fn get_column_stats(&self, table: &str, column: &str) -> DbResult<ColumnStats> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        let table_escaped = table.replace('`', "``");
        let column_escaped = column.replace('`', "``");

        let query = format!(
            "SELECT \
                SUM(CASE WHEN `{}` IS NULL THEN 1 ELSE 0 END) as null_count, \
                COUNT(DISTINCT `{}`) as distinct_count, \
                MIN(`{}`) as min_value, \
                MAX(`{}`) as max_value \
            FROM `{}`",
            column_escaped, column_escaped, column_escaped, column_escaped, table_escaped
        );

        let row: Row = conn
            .query_first(query)
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to get column stats: {}", e)))?
            .ok_or_else(|| DbError::Introspection("No stats returned".to_string()))?;

        Ok(ColumnStats {
            table_name: table.to_string(),
            column_name: column.to_string(),
            null_count: row.get("null_count").unwrap_or(0),
            distinct_count: row.get("distinct_count"),
            min_value: row.get("min_value"),
            max_value: row.get("max_value"),
        })
    }

    fn provider_type(&self) -> DatabaseType {
        DatabaseType::MySQL
    }

    async fn version(&self) -> DbResult<String> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        let result: Vec<String> = conn
            .query("SELECT VERSION()")
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get version: {}", e)))?;

        result.first()
            .cloned()
            .ok_or_else(|| DbError::Provider("No version returned".to_string()))
    }

    async fn query_table(
        &self,
        table: &str,
        limit: usize,
        offset: usize,
    ) -> DbResult<TableData> {
        let pool = self.pool.as_ref().ok_or(DbError::NotConnected)?;
        let mut conn = pool
            .get_conn()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))?;

        // Sanitize table name to prevent SQL injection
        let table_name = if table.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '`') {
            table.replace('`', "``")
        } else {
            return Err(DbError::Provider(format!("Invalid table name: {}", table)));
        };

        // Get total row count
        let count_query = format!("SELECT COUNT(*) as count FROM `{}`", table_name);
        let total_count: Option<u64> = conn
            .query_first(count_query)
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get row count: {}", e)))?
            .map(|c| c);
        let total_count = total_count.unwrap_or(0) as usize;

        // Get column names
        let columns_meta = self.get_columns(table).await?;
        let columns: Vec<String> = columns_meta.iter().map(|c| c.name.clone()).collect();

        // Query data with pagination
        let data_query = format!(
            "SELECT * FROM `{}` LIMIT {} OFFSET {}",
            table_name,
            limit,
            offset
        );

        // Get rows
        let rows: Vec<Row> = conn
            .query(data_query)
            .await
            .map_err(|e| DbError::Provider(format!("Failed to query table data: {}", e)))?;

        let mut result_rows = Vec::new();
        for row in rows {
            let mut values = Vec::new();
            for (idx, _col) in columns.iter().enumerate() {
                // Try to get value as String for each column
                let value: Option<String> = row.get(idx);
                let json_val = match value {
                    Some(v) => serde_json::Value::String(v),
                    None => serde_json::Value::Null,
                };
                values.push(json_val);
            }
            result_rows.push(values);
        }

        Ok(TableData {
            columns,
            rows: result_rows,
            total_count,
        })
    }
}
