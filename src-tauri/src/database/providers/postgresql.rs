//! PostgreSQL database provider implementation.

use async_trait::async_trait;
use deadpool_postgres::{Config, ManagerConfig, Pool, RecyclingMethod, Runtime};
use native_tls::TlsConnector;
use postgres_native_tls::MakeTlsConnector;
use tokio_postgres::NoTls;

use crate::database::config::{ConnectionConfig, PostgreSQLConfig};
use crate::database::error::DbError;
use crate::database::metadata::*;
use crate::database::provider::{DatabaseProvider, DbResult, TableData};
use crate::database::ssh::{SshTunnel, SshTunnelService};

/// PostgreSQL database provider.
pub struct PostgreSQLProvider {
    /// Connection pool
    pool: Option<Pool>,
    /// Configuration
    config: Option<PostgreSQLConfig>,
    /// Read-only mode flag
    read_only: bool,
    /// Active SSH tunnel
    ssh_tunnel: Option<SshTunnel>,
}

impl PostgreSQLProvider {
    /// Create a new PostgreSQL provider (not yet connected).
    pub fn new() -> Self {
        Self {
            pool: None,
            config: None,
            read_only: false,
            ssh_tunnel: None,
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
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()> {
        let pg_config = match config {
            ConnectionConfig::PostgreSQL(cfg) => cfg,
            _ => {
                return Err(DbError::Config(
                    "Invalid configuration type for PostgreSQL provider".to_string(),
                ));
            }
        };

        // Log connection parameters
        log::info!("PostgreSQL connection attempt:");
        log::info!("  Host: {}", pg_config.host);
        log::info!("  Port: {}", pg_config.port);
        log::info!("  Database: {}", pg_config.database);
        log::info!("  Username: {}", pg_config.username);
        log::info!("  Password: {}", if pg_config.password.is_some() { "***" } else { "(none)" });
        log::info!("  SSL: {}", pg_config.use_ssl);
        log::info!("  SSH Tunnel: {}", pg_config.ssh_tunnel.is_some());

        // Establish SSH tunnel if configured
        let (effective_host, effective_port, tunnel) =
            if let Some(ssh_config) = &pg_config.ssh_tunnel {
                log::info!("Establishing SSH tunnel for PostgreSQL connection");
                let tunnel = SshTunnelService::establish_tunnel(
                    ssh_config,
                    &pg_config.host,
                    pg_config.port,
                )
                .await?;

                let local_port = tunnel.local_port();
                log::info!(
                    "SSH tunnel established, using local port {}",
                    local_port
                );
                ("127.0.0.1".to_string(), local_port, Some(tunnel))
            } else {
                (pg_config.host.clone(), pg_config.port, None)
            };

        // Log effective connection parameters (after SSH tunnel resolution)
        log::info!("Effective connection parameters:");
        log::info!("  Effective Host: {}", effective_host);
        log::info!("  Effective Port: {}", effective_port);

        // Build connection config
        let mut db_config = Config::new();
        db_config.host = Some(effective_host.clone());
        db_config.port = Some(effective_port);
        db_config.dbname = Some(pg_config.database.clone());
        db_config.user = Some(pg_config.username.clone());
        db_config.password = pg_config.password.clone();
        db_config.manager = Some(ManagerConfig {
            recycling_method: RecyclingMethod::Fast,
        });

        // Create pool with or without TLS
        log::info!("Creating connection pool...");
        let pool = if pg_config.use_ssl {
            log::info!("Using TLS/SSL for connection");
            let connector = TlsConnector::builder()
                .danger_accept_invalid_certs(false)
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
                log::error!("  Host: {}", effective_host);
                log::error!("  Port: {}", effective_port);
                log::error!("  Database: {}", pg_config.database);
                log::error!("  Username: {}", pg_config.username);
                DbError::Provider(format!(
                    "Failed to get test connection: {}\nConnection details: {}:{}/{} (user: {})",
                    e, effective_host, effective_port, pg_config.database, pg_config.username
                ))
            })?;

        // Check if we can query
        log::info!("Executing test query SELECT 1...");
        client
            .query("SELECT 1", &[])
            .await
            .map_err(|e| DbError::Provider(format!("Connection test query failed: {}", e)))?;
        log::info!("Test query successful");

        self.pool = Some(pool);
        self.config = Some(pg_config.clone());
        self.read_only = false;
        self.ssh_tunnel = tunnel;

        if self.ssh_tunnel.is_some() {
            log::info!(
                "Connected to PostgreSQL database at {}:{}/{} via SSH tunnel",
                pg_config.host,
                pg_config.port,
                pg_config.database
            );
        } else {
            log::info!(
                "Connected to PostgreSQL database at {}:{}/{}",
                pg_config.host,
                pg_config.port,
                pg_config.database
            );
        }

        Ok(())
    }

    async fn disconnect(&mut self) -> DbResult<()> {
        // Close SSH tunnel first
        if let Some(mut tunnel) = self.ssh_tunnel.take() {
            log::info!("Closing SSH tunnel");
            tunnel.close().await?;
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
            let table_type_str: String = row.get("table_type");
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

            tables.push(TableMetadata {
                name: table_name,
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

        // Use 'public' schema by default (PostgreSQL default schema)
        let schema_name = "public";

        let query = r#"
            SELECT
                c.column_name,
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
            .query(query, &[&table, &schema_name])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query columns: {}", e)))?;

        let mut columns = Vec::new();
        for row in rows {
            let is_nullable: String = row.get("is_nullable");
            let column_default: Option<String> = row.get("column_default");
            let comment: Option<String> = row.get("comment");
            let is_primary_key: bool = row.get("is_primary_key");

            columns.push(ColumnMetadata {
                name: row.get("column_name"),
                table_name: row.get("table_name"),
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

        // Use 'public' schema by default (PostgreSQL default schema)
        let schema_name = "public";

        let query = r#"
            SELECT
                tc.constraint_name,
                tc.table_name,
                tc.constraint_type,
                array_agg(DISTINCT kcu.column_name ORDER BY kcu.column_name) as columns,
                ccu.table_name as referenced_table,
                array_agg(DISTINCT ccu.column_name ORDER BY ccu.column_name) as referenced_columns
            FROM information_schema.table_constraints tc
            LEFT JOIN information_schema.key_column_usage kcu
                ON tc.constraint_name = kcu.constraint_name
                AND tc.table_schema = kcu.table_schema
            LEFT JOIN information_schema.constraint_column_usage ccu
                ON tc.constraint_name = ccu.constraint_name
                AND tc.table_schema = ccu.table_schema
                AND tc.constraint_type = 'FOREIGN KEY'
            WHERE tc.table_name = $1
              AND tc.table_schema = $2
            GROUP BY tc.constraint_name, tc.table_name, tc.constraint_type, ccu.table_name
            ORDER BY tc.constraint_name
        "#;

        let rows = client
            .query(query, &[&table, &schema_name])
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

            let referenced_table: Option<String> = row.get("referenced_table");
            let referenced_columns: Option<Vec<String>> = if referenced_table.is_some() {
                // Try to get referenced_columns as Option to handle NULL
                let ref_cols: Option<Vec<String>> = row.try_get("referenced_columns").ok();
                ref_cols
            } else {
                None
            };

            constraints.push(ConstraintMetadata {
                name: row.get("constraint_name"),
                table_name: row.get("table_name"),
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

        // Use 'public' schema by default (PostgreSQL default schema)
        let schema_name = "public";

        let query = r#"
            SELECT
                i.indexname as index_name,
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
            GROUP BY i.indexname, i.tablename, idx.indisunique, idx.indisprimary
            ORDER BY i.indexname
        "#;

        let rows = client
            .query(query, &[&table, &schema_name])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query indexes: {}", e)))?;

        let mut indexes = Vec::new();
        for row in rows {
            let index_name: String = row.get("index_name");
            let is_primary: bool = row.get("is_primary");
            let is_unique: bool = row.get("is_unique");

            // Try to get columns as Option<Vec<String>> first to handle NULL from array_agg
            let columns: Option<Vec<String>> = row.try_get("columns").ok();
            let columns = columns.unwrap_or_default();

            indexes.push(IndexMetadata {
                name: index_name,
                table_name: row.get("table_name"),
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

        let query = r#"
            SELECT
                tc.constraint_name,
                kcu.table_name as from_table,
                kcu.column_name as from_column,
                ccu.table_name as to_table,
                ccu.column_name as to_column
            FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu
                ON tc.constraint_name = kcu.constraint_name
                AND tc.table_schema = kcu.table_schema
            JOIN information_schema.constraint_column_usage ccu
                ON tc.constraint_name = ccu.constraint_name
                AND tc.table_schema = ccu.table_schema
            WHERE tc.constraint_type = 'FOREIGN KEY'
            ORDER BY tc.constraint_name
        "#;

        let rows = client
            .query(query, &[])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to query relationships: {}", e)))?;

        let mut relationships = Vec::new();
        for row in rows {
            let from_table: String = row.get("from_table");
            let from_column: String = row.get("from_column");
            let to_table: String = row.get("to_table");
            let to_column: String = row.get("to_column");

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

        // Get row count
        let count_query = format!("SELECT COUNT(*) as count FROM \"{}\"", table);
        let count_row = client
            .query_one(&count_query, &[])
            .await
            .map_err(|e| DbError::Introspection(format!("Failed to get row count: {}", e)))?;
        let row_count: i64 = count_row.get("count");

        // Get table size
        let size_query = r#"
            SELECT pg_total_relation_size($1) as size_bytes
        "#;
        let size_row = client
            .query_one(size_query, &[&table])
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

        let query = format!(
            r#"
            SELECT
                COUNT(*) FILTER (WHERE "{}" IS NULL) as null_count,
                COUNT(DISTINCT "{}") as distinct_count,
                MIN("{}")::text as min_value,
                MAX("{}")::text as max_value
            FROM "{}"
            "#,
            column, column, column, column, table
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

        // Sanitize table name to prevent SQL injection
        let table_name = if table.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '"') {
            table.replace('"', "\"\"")
        } else {
            return Err(DbError::Provider(format!("Invalid table name: {}", table)));
        };

        // Get total row count
        let count_query = format!("SELECT COUNT(*) as count FROM \"{table_name}\"");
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
            "SELECT row_to_json(t) as row_data FROM (SELECT * FROM \"{table_name}\" LIMIT {} OFFSET {}) t",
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
