//! Database provider abstraction.
//!
//! This module defines the core `DatabaseProvider` trait that abstracts
//! database-specific operations for different database types.
//!
//! # Supported Database Paradigms
//!
//! The trait supports both relational and document databases:
//!
//! - **Relational** (SQLite, PostgreSQL, MySQL): Tables, columns, constraints, SQL
//! - **Document** (MongoDB): Collections, fields, schema inference, MQL
//!
//! # Backward Compatibility
//!
//! The trait evolution maintains full backward compatibility:
//!
//! - Existing methods (`get_tables()`, `get_columns()`) remain unchanged
//! - New methods (`get_containers()`, `get_container_structure()`) have defaults
//! - Defaults wrap existing methods for relational databases
//! - Document databases override the new methods directly

use async_trait::async_trait;

use super::config::ConnectionConfig;
use super::error::DbError;
use super::metadata::*;
use super::methods::{DatabaseTarget, ResolvedConnection};

/// Result type for database operations.
pub type DbResult<T> = Result<T, DbError>;

/// Trait for database providers.
///
/// This trait defines a unified interface for connecting to and introspecting
/// different databases, supporting both relational and document paradigms.
/// Implementations handle database-specific details while presenting a
/// consistent API.
///
/// # Connection Methods
///
/// Providers support two connection methods:
///
/// 1. **`connect_resolved()`** - New method that accepts a pre-resolved connection.
///    This is the preferred method as it works with the database-agnostic
///    connection method architecture.
///
/// 2. **`connect()`** - Legacy method for backward compatibility.
///    The default implementation converts the old config format and calls
///    `connect_resolved()`.
///
/// # Example
///
/// ```rust,ignore
/// // New approach (preferred)
/// let target = DatabaseTarget::new(DatabaseType::PostgreSQL, "mydb", "user")
///     .with_password("pass");
/// let method = ConnectionMethod::DirectTcp {
///     host: "localhost".to_string(),
///     port: 5432,
/// };
/// let resolver = create_resolver(&method)?;
/// let resolved = resolver.resolve().await?;
/// provider.connect_resolved(target, resolved).await?;
///
/// // Legacy approach (still supported)
/// let config = ConnectionConfig::PostgreSQL(PostgreSQLConfig { /* ... */ });
/// provider.connect(config).await?;
/// ```
#[async_trait]
pub trait DatabaseProvider: Send + Sync {
    // ========================================================================
    // Connection Lifecycle
    // ========================================================================

    /// Connect to the database using a pre-resolved connection.
    ///
    /// This is the preferred connection method that works with the
    /// database-agnostic connection method architecture. The connection
    /// has already been resolved to a concrete endpoint by a `ConnectionResolver`.
    ///
    /// # Arguments
    ///
    /// * `target` - Database target information (type, credentials, SSL config)
    /// * `connection` - Resolved connection with endpoint and optional cleanup callback
    ///
    /// # Example
    ///
    /// ```rust,ignore
    /// let target = DatabaseTarget::new(DatabaseType::PostgreSQL, "mydb", "user")
    ///     .with_password("pass")
    ///     .with_ssl(true);
    /// let resolved = resolver.resolve().await?;
    /// provider.connect_resolved(target, resolved).await?;
    /// ```
    async fn connect_resolved(
        &mut self,
        target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()>;

    /// Connect to the database using the provided configuration.
    ///
    /// This is the legacy connection method. The default implementation
    /// converts the configuration to the new format and calls `connect_resolved()`.
    ///
    /// # Note
    ///
    /// Implementations can override this method for custom behavior,
    /// but the default implementation should work for most cases.
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()> {
        // Convert legacy config to new format
        let (target, method) = match config {
            ConnectionConfig::SQLite(cfg) => {
                let path = cfg.path.to_string_lossy().to_string();
                let target = DatabaseTarget::new(DatabaseType::SQLite, &path, "");
                let method = crate::database::methods::ConnectionMethod::LocalFile {
                    path: cfg.path,
                    read_only: cfg.read_only,
                };
                (target, method)
            }
            ConnectionConfig::PostgreSQL(cfg) => {
                let mut target = DatabaseTarget::new(DatabaseType::PostgreSQL, &cfg.database, &cfg.username);
                if let Some(pwd) = cfg.password {
                    target = target.with_password(pwd);
                }
                if cfg.use_ssl {
                    target = target.with_ssl(true);
                }
                let method = if let Some(ssh) = cfg.ssh_tunnel {
                    crate::database::methods::ConnectionMethod::SshTunnel {
                        bastion: ssh,
                        target_host: cfg.host,
                        target_port: cfg.port,
                    }
                } else {
                    crate::database::methods::ConnectionMethod::DirectTcp {
                        host: cfg.host,
                        port: cfg.port,
                    }
                };
                (target, method)
            }
            ConnectionConfig::MySQL(cfg) => {
                let mut target = DatabaseTarget::new(DatabaseType::MySQL, &cfg.database, &cfg.username);
                if let Some(pwd) = cfg.password {
                    target = target.with_password(pwd);
                }
                if cfg.use_ssl {
                    target = target.with_ssl(true);
                }
                let method = if let Some(ssh) = cfg.ssh_tunnel {
                    crate::database::methods::ConnectionMethod::SshTunnel {
                        bastion: ssh,
                        target_host: cfg.host,
                        target_port: cfg.port,
                    }
                } else {
                    crate::database::methods::ConnectionMethod::DirectTcp {
                        host: cfg.host,
                        port: cfg.port,
                    }
                };
                (target, method)
            }
            ConnectionConfig::MongoDB(cfg) => {
                let target = cfg.to_database_target();
                let method = if let Some(ssh) = cfg.ssh_tunnel {
                    crate::database::methods::ConnectionMethod::SshTunnel {
                        bastion: ssh,
                        target_host: cfg.host,
                        target_port: cfg.port,
                    }
                } else {
                    crate::database::methods::ConnectionMethod::DirectTcp {
                        host: cfg.host,
                        port: cfg.port,
                    }
                };
                (target, method)
            }
        };

        // Create resolver and resolve connection
        let resolver = crate::database::methods::create_resolver(&method)?;
        let resolved = resolver.resolve().await?;

        // Call the new method
        self.connect_resolved(target, resolved).await
    }

    /// Disconnect from the database.
    async fn disconnect(&mut self) -> DbResult<()>;

    /// Test if the connection is still valid.
    async fn test_connection(&self) -> DbResult<bool>;

    /// Check if the connection is in read-only mode.
    async fn is_read_only(&self) -> DbResult<bool>;

    // ========================================================================
    // Schema Introspection
    // ========================================================================

    /// Get metadata for all tables in the database.
    async fn get_tables(&self) -> DbResult<Vec<TableMetadata>>;

    /// Get metadata for all columns in a specific table.
    async fn get_columns(&self, table: &str) -> DbResult<Vec<ColumnMetadata>>;

    /// Get all constraints for a specific table.
    async fn get_constraints(&self, table: &str) -> DbResult<Vec<ConstraintMetadata>>;

    /// Get all indexes for a specific table.
    async fn get_indexes(&self, table: &str) -> DbResult<Vec<IndexMetadata>>;

    /// Get all relationships (foreign keys) in the database.
    async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>>;

    // ========================================================================
    // Statistics
    // ========================================================================

    /// Get lightweight statistics for a specific table.
    async fn get_table_stats(&self, table: &str) -> DbResult<TableStats>;

    /// Get statistics for a specific column.
    async fn get_column_stats(&self, table: &str, column: &str) -> DbResult<ColumnStats>;

    // ========================================================================
    // Provider Metadata
    // ========================================================================

    /// Get the type of database provider.
    fn provider_type(&self) -> DatabaseType;

    /// Get the database paradigm (relational, document, etc.).
    ///
    /// # Default Implementation
    ///
    /// Returns `DatabaseParadigm::Relational` by default. Document database
    /// providers should override this to return `DatabaseParadigm::Document`.
    fn provider_paradigm(&self) -> DatabaseParadigm {
        self.provider_type().paradigm()
    }

    /// Get the database version.
    async fn version(&self) -> DbResult<String>;

    // ========================================================================
    // Unified Container API (Tables + Collections)
    // ========================================================================

    /// Get all containers (tables or collections) in the database.
    ///
    /// This is the unified API that works for both relational and document
    /// databases. For relational databases, containers are tables. For
    /// document databases, containers are collections.
    ///
    /// # Default Implementation
    ///
    /// Wraps `get_tables()` for relational databases. Document database
    /// providers should override this method.
    async fn get_containers(&self) -> DbResult<Vec<ContainerMetadata>> {
        let tables = self.get_tables().await?;
        Ok(tables.into_iter().map(ContainerMetadata::Table).collect())
    }

    /// Get the structure of a container (columns or fields).
    ///
    /// This is the unified API that works for both relational and document
    /// databases. For relational databases, this returns columns and constraints.
    /// For document databases, this returns fields and schema inference.
    ///
    /// # Default Implementation
    ///
    /// Wraps `get_columns()` and `get_constraints()` for relational databases.
    /// Document database providers should override this method.
    async fn get_container_structure(&self, container: &str) -> DbResult<ContainerStructure> {
        let columns = self.get_columns(container).await?;
        let constraints = self.get_constraints(container).await.unwrap_or_default();
        Ok(ContainerStructure::Relational { columns, constraints })
    }

    /// Get relationships for document databases.
    ///
    /// This method returns document-specific relationship metadata including
    /// manual references, DBRefs, and embedded documents.
    ///
    /// # Default Implementation
    ///
    /// Returns an empty vector by default. Document database providers
    /// should override this method.
    async fn get_document_relationships(&self) -> DbResult<Vec<DocumentRelationshipMetadata>> {
        Ok(Vec::new())
    }

    // ========================================================================
    // Data Query
    // ========================================================================

    /// Query data from a specific table with pagination.
    async fn query_table(
        &self,
        table: &str,
        limit: usize,
        offset: usize,
    ) -> DbResult<TableData>;

    /// Query data from a container (table or collection) with pagination.
    ///
    /// This is the unified API that works for both relational and document
    /// databases.
    ///
    /// # Default Implementation
    ///
    /// Wraps `query_table()` for relational databases. Document database
    /// providers should override this method.
    async fn query_container(
        &self,
        container: &str,
        limit: usize,
        offset: usize,
    ) -> DbResult<ContainerData> {
        let table_data = self.query_table(container, limit, offset).await?;
        Ok(ContainerData::Table(table_data))
    }
}

/// Table data response with rows and column information.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct TableData {
    /// Column names
    pub columns: Vec<String>,
    /// Rows of data (each row is a vector of string values)
    pub rows: Vec<Vec<serde_json::Value>>,
    /// Total row count (for pagination)
    pub total_count: usize,
}

/// Unified container data for tables (relational) and collections (document).
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ContainerData {
    /// Relational table data
    Table(TableData),
    /// Document collection data
    Collection(CollectionData),
}

/// Collection data response for document databases.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CollectionData {
    /// Documents as JSON objects
    pub documents: Vec<serde_json::Value>,
    /// Total document count (for pagination)
    pub total_count: usize,
    /// Field names observed in the returned documents
    pub field_names: Vec<String>,
}
