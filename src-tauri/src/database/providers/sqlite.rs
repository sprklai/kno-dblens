//! SQLite database provider implementation.

use async_trait::async_trait;
use diesel::prelude::*;
use diesel::r2d2::{self, ConnectionManager, Pool};
use diesel::sqlite::SqliteConnection;

use crate::database::config::{ConnectionConfig, SQLiteConfig};
use crate::database::error::DbError;
use crate::database::metadata::*;
use crate::database::provider::{DatabaseProvider, DbResult};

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
    fn get_connection(&self) -> DbResult<r2d2::PooledConnection<ConnectionManager<SqliteConnection>>> {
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
                ))
            }
        };

        // Verify the database file exists
        if !sqlite_config.path.exists() {
            return Err(DbError::Config(format!(
                "Database file does not exist: {}",
                sqlite_config.path.display()
            )));
        }

        let db_url = sqlite_config.path.to_string_lossy().to_string();
        let manager = ConnectionManager::<SqliteConnection>::new(&db_url);

        let pool = Pool::builder()
            .max_size(5)
            .build(manager)
            .map_err(|e| DbError::Provider(format!("Failed to create connection pool: {}", e)))?;

        // Test the connection
        let mut conn = pool
            .get()
            .map_err(|e| DbError::Provider(format!("Failed to get test connection: {}", e)))?;

        // Enable read-only mode if requested
        if sqlite_config.read_only {
            diesel::sql_query("PRAGMA query_only = ON")
                .execute(&mut conn)
                .map_err(|e| DbError::Provider(format!("Failed to enable read-only mode: {}", e)))?;
        }

        self.pool = Some(pool);
        self.config = Some(sqlite_config);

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
                let result = diesel::sql_query("SELECT 1")
                    .execute(&mut conn);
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
             ORDER BY name"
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
        use diesel::sql_types::{Integer, Text, Bool, Nullable};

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
        use diesel::sql_types::{Integer, Text, Bool, Nullable};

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
        use diesel::sql_types::{Integer, Text, Bool};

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
                        for (from_col, to_col) in constraint.columns.iter().zip(ref_columns.iter()) {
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
}
