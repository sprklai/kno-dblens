//! SQLite database provider implementation.

use async_trait::async_trait;
use diesel::prelude::*;
use diesel::r2d2::{self, ConnectionManager, Pool};
use diesel::sqlite::SqliteConnection;
use std::time::Duration;

use crate::database::config::{ConnectionConfig, SQLiteConfig};
use crate::database::error::DbError;
use crate::database::metadata::*;
use crate::database::methods::{ConnectionEndpoint, DatabaseTarget, ResolvedConnection};
use crate::database::provider::{DatabaseProvider, DbResult, TableData};

/// SQLite database provider.
pub struct SQLiteProvider {
    /// Connection pool
    pool: Option<Pool<ConnectionManager<SqliteConnection>>>,
    /// Configuration
    config: Option<SQLiteConfig>,
}

impl SQLiteProvider {
    /// Create a new SQLite provider (not yet connected).
    pub fn new() -> Self {
        Self {
            pool: None,
            config: None,
        }
    }

    /// Get a connection from the pool.
    fn get_connection(
        &self,
    ) -> DbResult<r2d2::PooledConnection<ConnectionManager<SqliteConnection>>> {
        self.pool
            .as_ref()
            .ok_or(DbError::NotConnected)?
            .get()
            .map_err(|e| DbError::Provider(format!("Failed to get connection: {}", e)))
    }
}

impl Default for SQLiteProvider {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl DatabaseProvider for SQLiteProvider {
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()> {
        let sqlite_config = match config {
            ConnectionConfig::SQLite(cfg) => cfg,
            _ => {
                return Err(DbError::Config(
                    "Invalid configuration type for SQLite provider".to_string(),
                ));
            }
        };

        // Verify the database file exists (skip for :memory: databases)
        let db_url = sqlite_config.path.to_string_lossy().to_string();
        if db_url != ":memory:" && !sqlite_config.path.exists() {
            return Err(DbError::Config(format!(
                "Database file does not exist: {}",
                sqlite_config.path.display()
            )));
        }

        let manager = ConnectionManager::<SqliteConnection>::new(&db_url);

        let pool = Pool::builder()
            .max_size(5)
            .connection_timeout(Duration::from_secs(30))
            .idle_timeout(Some(Duration::from_secs(300)))
            .max_lifetime(Some(Duration::from_secs(1800)))
            .build(manager)
            .map_err(|e| DbError::Provider(format!("Failed to create connection pool: {}", e)))?;

        // Test the connection and configure SQLite pragmas
        let mut conn = pool
            .get()
            .map_err(|e| DbError::Provider(format!("Failed to get test connection: {}", e)))?;

        // Configure SQLite for better concurrency and reduce lock contention
        // WAL mode allows concurrent readers and writers
        diesel::sql_query("PRAGMA journal_mode = WAL")
            .execute(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to enable WAL mode: {}", e)))?;

        // Set busy timeout to handle temporary locks (30 seconds)
        diesel::sql_query("PRAGMA busy_timeout = 30000")
            .execute(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to set busy timeout: {}", e)))?;

        // Use NORMAL synchronous mode for better performance while maintaining safety
        diesel::sql_query("PRAGMA synchronous = NORMAL")
            .execute(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to set synchronous mode: {}", e)))?;

        // Set WAL auto-checkpoint to 1000 pages (default is 1000)
        diesel::sql_query("PRAGMA wal_autocheckpoint = 1000")
            .execute(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to set WAL autocheckpoint: {}", e)))?;

        // Enable read-only mode if requested
        if sqlite_config.read_only {
            diesel::sql_query("PRAGMA query_only = ON")
                .execute(&mut conn)
                .map_err(|e| {
                    DbError::Provider(format!("Failed to enable read-only mode: {}", e))
                })?;
        }

        self.pool = Some(pool);
        self.config = Some(sqlite_config);

        log::info!("Connected to SQLite database at: {}", db_url);

        Ok(())
    }

    async fn connect_resolved(
        &mut self,
        _target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()> {
        // Extract the file path from the endpoint
        let path = match connection.endpoint {
            ConnectionEndpoint::File { path } => path,
            ConnectionEndpoint::Tcp { .. } => {
                return Err(DbError::Config(
                    "SQLite requires a file endpoint, not TCP".to_string(),
                ));
            }
        };

        let db_url = path.to_string_lossy().to_string();

        // Verify the database file exists (skip for :memory: databases)
        if db_url != ":memory:" && !path.exists() {
            return Err(DbError::Config(format!(
                "Database file does not exist: {}",
                path.display()
            )));
        }

        let manager = ConnectionManager::<SqliteConnection>::new(&db_url);

        let pool = Pool::builder()
            .max_size(5)
            .connection_timeout(Duration::from_secs(30))
            .idle_timeout(Some(Duration::from_secs(300)))
            .max_lifetime(Some(Duration::from_secs(1800)))
            .build(manager)
            .map_err(|e| DbError::Provider(format!("Failed to create connection pool: {}", e)))?;

        // Test the connection and configure SQLite pragmas
        let mut conn = pool
            .get()
            .map_err(|e| DbError::Provider(format!("Failed to get test connection: {}", e)))?;

        // Configure SQLite for better concurrency and reduce lock contention
        // WAL mode allows concurrent readers and writers
        diesel::sql_query("PRAGMA journal_mode = WAL")
            .execute(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to enable WAL mode: {}", e)))?;

        // Set busy timeout to handle temporary locks (30 seconds)
        diesel::sql_query("PRAGMA busy_timeout = 30000")
            .execute(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to set busy timeout: {}", e)))?;

        // Use NORMAL synchronous mode for better performance while maintaining safety
        diesel::sql_query("PRAGMA synchronous = NORMAL")
            .execute(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to set synchronous mode: {}", e)))?;

        // Set WAL auto-checkpoint to 1000 pages (default is 1000)
        diesel::sql_query("PRAGMA wal_autocheckpoint = 1000")
            .execute(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to set WAL autocheckpoint: {}", e)))?;

        self.pool = Some(pool);
        self.config = Some(SQLiteConfig {
            path,
            read_only: false, // Default to false; use legacy connect() for read_only support
        });

        // Execute cleanup callback if present (typically not for SQLite)
        if let Some(cleanup) = connection.cleanup {
            cleanup().await;
        }

        log::info!("Connected to SQLite database at: {}", db_url);

        Ok(())
    }

    async fn disconnect(&mut self) -> DbResult<()> {
        self.pool = None;
        self.config = None;
        log::info!("Disconnected from SQLite database");
        Ok(())
    }

    async fn test_connection(&self) -> DbResult<bool> {
        if self.pool.is_none() {
            return Ok(false);
        }

        match self.get_connection() {
            Ok(mut conn) => {
                // Simple query to test connection
                let result = diesel::sql_query("SELECT 1").execute(&mut conn);
                Ok(result.is_ok())
            }
            Err(_) => Ok(false),
        }
    }

    async fn is_read_only(&self) -> DbResult<bool> {
        Ok(self.config.as_ref().map(|c| c.read_only).unwrap_or(false))
    }

    async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
        use diesel::sql_types::Text;

        #[derive(QueryableByName)]
        struct TableRow {
            #[diesel(sql_type = Text)]
            name: String,
            #[diesel(sql_type = Text)]
            r#type: String,
        }

        let mut conn = self.get_connection()?;

        // Query sqlite_master for tables and views
        let results: Vec<TableRow> = diesel::sql_query(
            "SELECT name, type FROM sqlite_master 
             WHERE type IN ('table', 'view') 
             AND name NOT LIKE 'sqlite_%'
             ORDER BY name",
        )
        .load(&mut conn)
        .map_err(|e| DbError::Introspection(format!("Failed to query tables: {}", e)))?;

        let mut tables = Vec::new();
        for row in results {
            let table_type = match row.r#type.as_str() {
                "table" => TableType::Table,
                "view" => TableType::View,
                _ => TableType::Table,
            };

            // Get row count for tables (not views)
            let row_count = if matches!(table_type, TableType::Table) {
                #[derive(QueryableByName)]
                struct CountRow {
                    #[diesel(sql_type = diesel::sql_types::BigInt)]
                    count: i64,
                }

                let count_query = format!("SELECT COUNT(*) as count FROM \"{}\"", row.name);
                diesel::sql_query(&count_query)
                    .get_result::<CountRow>(&mut conn)
                    .ok()
                    .map(|r| r.count)
            } else {
                None
            };

            tables.push(TableMetadata {
                name: row.name,
                schema: None, // SQLite doesn't have schemas
                table_type,
                comment: None,
                row_count,
            });
        }

        Ok(tables)
    }

    async fn get_columns(&self, table: &str) -> DbResult<Vec<ColumnMetadata>> {
        use diesel::sql_types::{Bool, Integer, Nullable, Text};

        #[derive(QueryableByName)]
        struct ColumnRow {
            #[diesel(sql_type = Integer)]
            cid: i32,
            #[diesel(sql_type = Text)]
            name: String,
            #[diesel(sql_type = Text)]
            r#type: String,
            #[diesel(sql_type = Bool)]
            notnull: bool,
            #[diesel(sql_type = Nullable<Text>)]
            dflt_value: Option<String>,
            #[diesel(sql_type = Bool)]
            pk: bool,
        }

        let mut conn = self.get_connection()?;

        // Use PRAGMA table_info to get column information
        let query = format!("PRAGMA table_info(\"{}\")", table);
        let results: Vec<ColumnRow> = diesel::sql_query(&query)
            .load(&mut conn)
            .map_err(|e| DbError::Introspection(format!("Failed to query columns: {}", e)))?;

        let columns = results
            .into_iter()
            .map(|row| ColumnMetadata {
                name: row.name,
                table_name: table.to_string(),
                data_type: row.r#type,
                is_nullable: !row.notnull,
                is_primary_key: row.pk,
                default_value: row.dflt_value,
                comment: None,
                ordinal_position: row.cid,
            })
            .collect();

        Ok(columns)
    }

    async fn get_constraints(&self, table: &str) -> DbResult<Vec<ConstraintMetadata>> {
        use diesel::sql_types::{Bool, Integer, Nullable, Text};

        #[derive(QueryableByName)]
        struct TableInfoRow {
            #[diesel(sql_type = Integer)]
            cid: i32,
            #[diesel(sql_type = Text)]
            name: String,
            #[diesel(sql_type = Text)]
            r#type: String,
            #[diesel(sql_type = Bool)]
            notnull: bool,
            #[diesel(sql_type = Nullable<Text>)]
            dflt_value: Option<String>,
            #[diesel(sql_type = Bool)]
            pk: bool,
        }

        #[derive(QueryableByName)]
        struct ForeignKeyRow {
            #[diesel(sql_type = Integer)]
            id: i32,
            #[diesel(sql_type = Integer)]
            seq: i32,
            #[diesel(sql_type = Text)]
            table: String,
            #[diesel(sql_type = Text)]
            from: String,
            #[diesel(sql_type = Text)]
            to: String,
            #[diesel(sql_type = Text)]
            on_update: String,
            #[diesel(sql_type = Text)]
            on_delete: String,
            #[diesel(sql_type = Text)]
            r#match: String,
        }

        let mut conn = self.get_connection()?;
        let mut constraints = Vec::new();

        // Get primary key constraints from table_info
        let table_info_query = format!("PRAGMA table_info(\"{}\")", table);
        let pk_columns: Vec<String> = diesel::sql_query(&table_info_query)
            .load::<TableInfoRow>(&mut conn)
            .map_err(|e| DbError::Introspection(format!("Failed to query table info: {}", e)))?
            .into_iter()
            .filter_map(|row| if row.pk { Some(row.name) } else { None })
            .collect();

        if !pk_columns.is_empty() {
            constraints.push(ConstraintMetadata {
                name: format!("{}_pk", table),
                table_name: table.to_string(),
                constraint_type: ConstraintType::PrimaryKey,
                columns: pk_columns,
                referenced_table: None,
                referenced_columns: None,
            });
        }

        // Get foreign key constraints
        let fk_query = format!("PRAGMA foreign_key_list(\"{}\")", table);
        let fk_results: Vec<ForeignKeyRow> = diesel::sql_query(&fk_query)
            .load(&mut conn)
            .map_err(|e| DbError::Introspection(format!("Failed to query foreign keys: {}", e)))?;

        for row in fk_results {
            constraints.push(ConstraintMetadata {
                name: format!("{}_fk_{}", table, row.id),
                table_name: table.to_string(),
                constraint_type: ConstraintType::ForeignKey,
                columns: vec![row.from],
                referenced_table: Some(row.table),
                referenced_columns: Some(vec![row.to]),
            });
        }

        Ok(constraints)
    }

    async fn get_indexes(&self, table: &str) -> DbResult<Vec<IndexMetadata>> {
        use diesel::sql_types::{Bool, Integer, Text};

        #[derive(QueryableByName)]
        struct IndexListRow {
            #[diesel(sql_type = Integer)]
            seq: i32,
            #[diesel(sql_type = Text)]
            name: String,
            #[diesel(sql_type = Bool)]
            unique: bool,
            #[diesel(sql_type = Text)]
            origin: String,
            #[diesel(sql_type = Bool)]
            partial: bool,
        }

        #[derive(QueryableByName)]
        struct IndexInfoRow {
            #[diesel(sql_type = Integer)]
            seqno: i32,
            #[diesel(sql_type = Integer)]
            cid: i32,
            #[diesel(sql_type = diesel::sql_types::Nullable<Text>)]
            name: Option<String>,
        }

        let mut conn = self.get_connection()?;

        // Get index list
        let index_query = format!("PRAGMA index_list(\"{}\")", table);
        let index_results: Vec<IndexListRow> = diesel::sql_query(&index_query)
            .load(&mut conn)
            .map_err(|e| DbError::Introspection(format!("Failed to query indexes: {}", e)))?;

        let mut indexes = Vec::new();
        for index_row in index_results {
            // Get columns in this index
            let index_info_query = format!("PRAGMA index_info(\"{}\")", index_row.name);
            let columns: Vec<String> = diesel::sql_query(&index_info_query)
                .load::<IndexInfoRow>(&mut conn)
                .map_err(|e| DbError::Introspection(format!("Failed to query index info: {}", e)))?
                .into_iter()
                .filter_map(|row| row.name)
                .collect();

            indexes.push(IndexMetadata {
                name: index_row.name,
                table_name: table.to_string(),
                is_unique: index_row.unique,
                columns,
                is_primary: false, // SQLite doesn't mark primary key indexes explicitly
            });
        }

        Ok(indexes)
    }

    async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
        let tables = self.get_tables().await?;
        let mut relationships = Vec::new();

        for table in tables {
            if !matches!(table.table_type, TableType::Table) {
                continue;
            }

            let constraints = self.get_constraints(&table.name).await?;

            for constraint in constraints {
                if constraint.constraint_type == ConstraintType::ForeignKey {
                    if let (Some(ref_table), Some(ref_columns)) =
                        (constraint.referenced_table, constraint.referenced_columns)
                    {
                        for (from_col, to_col) in constraint.columns.iter().zip(ref_columns.iter())
                        {
                            relationships.push(RelationshipMetadata {
                                id: format!("{}_{}_{}_{}", table.name, from_col, ref_table, to_col),
                                from_table: table.name.clone(),
                                from_column: from_col.clone(),
                                to_table: ref_table.clone(),
                                to_column: to_col.clone(),
                                is_explicit: true,
                                relationship_type: RelationshipType::ManyToOne,
                                confidence: Some(1.0),
                            });
                        }
                    }
                }
            }
        }

        Ok(relationships)
    }

    async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
        use diesel::sql_types::BigInt;

        #[derive(QueryableByName)]
        struct CountRow {
            #[diesel(sql_type = BigInt)]
            count: i64,
        }

        let mut conn = self.get_connection()?;

        // Get row count
        let count_query = format!("SELECT COUNT(*) as count FROM \"{}\"", table);
        let row_count: i64 = diesel::sql_query(&count_query)
            .get_result::<CountRow>(&mut conn)
            .map(|r| r.count)
            .map_err(|e| DbError::Introspection(format!("Failed to get row count: {}", e)))?;

        Ok(TableStats {
            table_name: table.to_string(),
            row_count,
            size_bytes: None, // SQLite doesn't easily provide table size
            last_modified: None,
        })
    }

    async fn get_column_stats(&self, table: &str, column: &str) -> DbResult<ColumnStats> {
        use diesel::sql_types::BigInt;

        #[derive(QueryableByName)]
        struct CountRow {
            #[diesel(sql_type = BigInt)]
            count: i64,
        }

        let mut conn = self.get_connection()?;

        // Get null count
        let null_query = format!(
            "SELECT COUNT(*) as count FROM \"{}\" WHERE \"{}\" IS NULL",
            table, column
        );
        let null_count: i64 = diesel::sql_query(&null_query)
            .get_result::<CountRow>(&mut conn)
            .map(|r| r.count)
            .map_err(|e| DbError::Introspection(format!("Failed to get null count: {}", e)))?;

        // Get distinct count
        let distinct_query = format!(
            "SELECT COUNT(DISTINCT \"{}\") as count FROM \"{}\"",
            column, table
        );
        let distinct_count: Option<i64> = diesel::sql_query(&distinct_query)
            .get_result::<CountRow>(&mut conn)
            .ok()
            .map(|r| r.count);

        Ok(ColumnStats {
            table_name: table.to_string(),
            column_name: column.to_string(),
            null_count,
            distinct_count,
            min_value: None,
            max_value: None,
        })
    }

    fn provider_type(&self) -> DatabaseType {
        DatabaseType::SQLite
    }

    async fn version(&self) -> DbResult<String> {
        use diesel::sql_types::Text;

        #[derive(QueryableByName)]
        struct VersionRow {
            #[diesel(sql_type = Text)]
            version: String,
        }

        let mut conn = self.get_connection()?;

        let version: String = diesel::sql_query("SELECT sqlite_version() as version")
            .get_result::<VersionRow>(&mut conn)
            .map(|r| r.version)
            .map_err(|e| DbError::Provider(format!("Failed to get SQLite version: {}", e)))?;

        Ok(version)
    }



    async fn query_table(
        &self,
        table: &str,
        limit: usize,
        offset: usize,
    ) -> DbResult<TableData> {
        use diesel::sql_types::BigInt;

        // Sanitize table name to prevent SQL injection
        let table_name = if table.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '"') {
            table.replace('"', "\"\"")
        } else {
            return Err(DbError::Provider(format!("Invalid table name: {}", table)));
        };

        let mut conn = self.get_connection()?;

        // Get total row count
        #[derive(QueryableByName)]
        struct CountRow {
            #[diesel(sql_type = BigInt)]
            count: i64,
        }

        let count_query = format!("SELECT COUNT(*) as count FROM \"{table_name}\"");
        let total_count: i64 = diesel::sql_query(&count_query)
            .get_result::<CountRow>(&mut conn)
            .map(|r| r.count)
            .map_err(|e| DbError::Provider(format!("Failed to get row count: {}", e)))?;

        // Get column names
        let columns_meta = self.get_columns(table).await?;
        let columns: Vec<String> = columns_meta.iter().map(|c| c.name.clone()).collect();

        // Query data with pagination - use raw SQL for each row as JSON
        let data_query = format!(
            "SELECT json_object({}) as row_data FROM \"{table_name}\" LIMIT {} OFFSET {}",
            columns.iter()
                .map(|c| format!("'{}', \"{}\"", c, c))
                .collect::<Vec<_>>()
                .join(", "),
            limit,
            offset
        );

        #[derive(QueryableByName)]
        struct JsonRow {
            #[diesel(sql_type = diesel::sql_types::Text)]
            row_data: String,
        }

        let json_rows = diesel::sql_query(&data_query)
            .load::<JsonRow>(&mut conn)
            .map_err(|e| DbError::Provider(format!("Failed to query table data: {}", e)))?;

        let rows: Vec<Vec<serde_json::Value>> = json_rows
            .into_iter()
            .filter_map(|row| {
                let parsed: serde_json::Value = serde_json::from_str(&row.row_data).ok()?;
                let mut values = Vec::new();
                for col in &columns {
                    values.push(parsed.get(col).cloned().unwrap_or(serde_json::Value::Null));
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use tempfile::TempDir;

    // Helper to create a test database with sample schema
    fn create_test_db() -> (TempDir, PathBuf) {
        let temp_dir = TempDir::new().unwrap();
        let db_path = temp_dir.path().join("test.db");

        let mut conn = SqliteConnection::establish(db_path.to_str().unwrap()).unwrap();

        // Create test schema
        diesel::sql_query(
            "CREATE TABLE users (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE,
                created_at TEXT,
                deleted_at TEXT
            )",
        )
        .execute(&mut conn)
        .unwrap();

        diesel::sql_query(
            "CREATE TABLE posts (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                status TEXT DEFAULT 'draft',
                FOREIGN KEY (user_id) REFERENCES users(id)
            )",
        )
        .execute(&mut conn)
        .unwrap();

        diesel::sql_query("CREATE INDEX idx_posts_user_id ON posts(user_id)")
            .execute(&mut conn)
            .unwrap();

        // Insert test data
        diesel::sql_query(
            "INSERT INTO users (name, email, created_at) VALUES 
             ('Alice', 'alice@example.com', '2024-01-01'),
             ('Bob', 'bob@example.com', '2024-01-02')",
        )
        .execute(&mut conn)
        .unwrap();

        diesel::sql_query(
            "INSERT INTO posts (user_id, title, status) VALUES 
             (1, 'First Post', 'published'),
             (1, 'Second Post', 'draft'),
             (2, 'Bob Post', 'published')",
        )
        .execute(&mut conn)
        .unwrap();

        (temp_dir, db_path)
    }

    #[tokio::test]
    async fn test_connect_to_file() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path.clone(),
            read_only: false,
        });

        let result = provider.connect(config).await;
        assert!(result.is_ok(), "Failed to connect: {:?}", result.err());
        assert!(provider.pool.is_some());
        assert!(provider.config.is_some());
    }

    #[tokio::test]
    async fn test_disconnect() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();
        assert!(provider.pool.is_some());

        provider.disconnect().await.unwrap();
        assert!(provider.pool.is_none());
        assert!(provider.config.is_none());
    }

    #[tokio::test]
    async fn test_reconnect() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path.clone(),
            read_only: false,
        });

        // First connection
        provider.connect(config.clone()).await.unwrap();
        assert!(provider.test_connection().await.unwrap());

        // Disconnect
        provider.disconnect().await.unwrap();
        assert!(!provider.test_connection().await.unwrap());

        // Reconnect
        provider.connect(config).await.unwrap();
        assert!(provider.test_connection().await.unwrap());
    }

    #[tokio::test]
    async fn test_get_tables() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();
        let tables = provider.get_tables().await.unwrap();

        assert_eq!(tables.len(), 2);
        assert!(tables.iter().any(|t| t.name == "users"));
        assert!(tables.iter().any(|t| t.name == "posts"));

        // Verify row counts
        let users_table = tables.iter().find(|t| t.name == "users").unwrap();
        assert_eq!(users_table.row_count, Some(2));
    }

    #[tokio::test]
    async fn test_get_columns_with_types() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();
        let columns = provider.get_columns("users").await.unwrap();

        assert_eq!(columns.len(), 5);

        // Verify id column (SQLite PRIMARY KEY columns are nullable unless explicitly NOT NULL)
        let id_col = columns.iter().find(|c| c.name == "id").unwrap();
        assert_eq!(id_col.data_type, "INTEGER");
        assert!(id_col.is_primary_key);

        // Verify name column
        let name_col = columns.iter().find(|c| c.name == "name").unwrap();
        assert_eq!(name_col.data_type, "TEXT");
        assert!(!name_col.is_primary_key);
        assert!(!name_col.is_nullable);

        // Verify email column
        let email_col = columns.iter().find(|c| c.name == "email").unwrap();
        assert_eq!(email_col.data_type, "TEXT");
        assert!(email_col.is_nullable);
    }

    #[tokio::test]
    async fn test_get_constraints() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();

        // Test primary key constraint
        let user_constraints = provider.get_constraints("users").await.unwrap();
        assert!(
            user_constraints
                .iter()
                .any(|c| c.constraint_type == ConstraintType::PrimaryKey)
        );

        // Test foreign key constraint
        let post_constraints = provider.get_constraints("posts").await.unwrap();
        let fk = post_constraints
            .iter()
            .find(|c| c.constraint_type == ConstraintType::ForeignKey)
            .unwrap();
        assert_eq!(fk.columns, vec!["user_id"]);
        assert_eq!(fk.referenced_table, Some("users".to_string()));
    }

    #[tokio::test]
    async fn test_get_indexes() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();
        let indexes = provider.get_indexes("posts").await.unwrap();

        // Should have our custom index
        assert!(indexes.iter().any(|i| i.name == "idx_posts_user_id"));

        let idx = indexes
            .iter()
            .find(|i| i.name == "idx_posts_user_id")
            .unwrap();
        assert_eq!(idx.columns, vec!["user_id"]);
        assert!(!idx.is_unique);
    }

    #[tokio::test]
    async fn test_get_relationships_foreign_keys() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();
        let relationships = provider.get_relationships().await.unwrap();

        assert_eq!(relationships.len(), 1);

        let rel = &relationships[0];
        assert_eq!(rel.from_table, "posts");
        assert_eq!(rel.from_column, "user_id");
        assert_eq!(rel.to_table, "users");
        assert_eq!(rel.to_column, "id");
        assert!(rel.is_explicit);
        assert_eq!(rel.confidence, Some(1.0));
    }

    #[tokio::test]
    async fn test_read_only_mode_enforcement() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: true,
        });

        provider.connect(config).await.unwrap();

        // Verify read-only mode is set
        assert!(provider.is_read_only().await.unwrap());

        // Try to insert (should fail in read-only mode)
        let mut conn = provider.get_connection().unwrap();
        let result = diesel::sql_query(
            "INSERT INTO users (name, email) VALUES ('Charlie', 'charlie@example.com')",
        )
        .execute(&mut conn);

        assert!(result.is_err(), "Insert should fail in read-only mode");
    }

    #[tokio::test]
    async fn test_read_only_detection() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        // Test with read_only = false
        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path.clone(),
            read_only: false,
        });
        provider.connect(config).await.unwrap();
        assert!(!provider.is_read_only().await.unwrap());

        provider.disconnect().await.unwrap();

        // Test with read_only = true
        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: true,
        });
        provider.connect(config).await.unwrap();
        assert!(provider.is_read_only().await.unwrap());
    }

    #[tokio::test]
    async fn test_file_not_found() {
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from("/nonexistent/path/database.db"),
            read_only: false,
        });

        let result = provider.connect(config).await;
        assert!(result.is_err());

        match result.err().unwrap() {
            DbError::Config(msg) => assert!(msg.contains("does not exist")),
            _ => panic!("Expected Config error"),
        }
    }

    // Note: SQLite is very permissive and will accept almost any file.
    // The test_file_not_found test covers the error case we can reliably test.

    #[tokio::test]
    async fn test_get_table_stats() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();
        let stats = provider.get_table_stats("posts").await.unwrap();

        assert_eq!(stats.table_name, "posts");
        assert_eq!(stats.row_count, 3);
    }

    #[tokio::test]
    async fn test_get_column_stats() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();
        let stats = provider.get_column_stats("posts", "status").await.unwrap();

        assert_eq!(stats.column_name, "status");
        assert_eq!(stats.null_count, 0);
        assert_eq!(stats.distinct_count, Some(2)); // 'published' and 'draft'
    }

    #[tokio::test]
    async fn test_version() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });

        provider.connect(config).await.unwrap();
        let version = provider.version().await.unwrap();

        assert!(!version.is_empty());
        assert!(
            version.contains('.'),
            "Version should contain dots: {}",
            version
        );
    }

    #[tokio::test]
    async fn test_provider_type() {
        let provider = SQLiteProvider::new();
        assert_eq!(provider.provider_type(), DatabaseType::SQLite);
    }

    #[tokio::test]
    async fn test_test_connection() {
        let (_temp_dir, db_path) = create_test_db();
        let mut provider = SQLiteProvider::new();

        // Before connection
        assert!(!provider.test_connection().await.unwrap());

        // After connection
        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: db_path,
            read_only: false,
        });
        provider.connect(config).await.unwrap();
        assert!(provider.test_connection().await.unwrap());

        // After disconnection
        provider.disconnect().await.unwrap();
        assert!(!provider.test_connection().await.unwrap());
    }

    #[tokio::test]
    async fn test_wrong_config_type() {
        let mut provider = SQLiteProvider::new();

        // Try to connect with PostgreSQL config (wrong type)
        use crate::database::config::PostgreSQLConfig;
        let config = ConnectionConfig::PostgreSQL(PostgreSQLConfig {
            host: "localhost".to_string(),
            port: 5432,
            database: "test".to_string(),
            username: "user".to_string(),
            password: None,
            use_ssl: false,
            ssh_tunnel: None,
        });

        let result = provider.connect(config).await;
        assert!(result.is_err());

        match result.err().unwrap() {
            DbError::Config(msg) => assert!(msg.contains("Invalid configuration type")),
            _ => panic!("Expected Config error"),
        }
    }
}
