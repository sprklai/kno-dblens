//! Database provider abstraction.
//!
//! This module defines the core `DatabaseProvider` trait that abstracts
//! database-specific operations for different database types.

use async_trait::async_trait;

use super::config::ConnectionConfig;
use super::error::DbError;
use super::metadata::*;

/// Result type for database operations.
pub type DbResult<T> = Result<T, DbError>;

/// Trait for database providers.
///
/// This trait defines a unified interface for connecting to and introspecting
/// different relational databases. Implementations handle database-specific
/// details while presenting a consistent API.
#[async_trait]
pub trait DatabaseProvider: Send + Sync {
    // ========================================================================
    // Connection Lifecycle
    // ========================================================================

    /// Connect to the database using the provided configuration.
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()>;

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

    /// Get the database version.
    async fn version(&self) -> DbResult<String>;
}
