//! Database metadata structures.
//!
//! This module defines the core metadata structures used to represent
//! database schema information in a database-agnostic way.

use serde::{Deserialize, Serialize};

/// Represents the type of database provider.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DatabaseType {
    /// SQLite database
    SQLite,
    /// PostgreSQL database (future)
    #[allow(dead_code)]
    PostgreSQL,
    /// MySQL database (future)
    #[allow(dead_code)]
    MySQL,
}

impl std::fmt::Display for DatabaseType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DatabaseType::SQLite => write!(f, "SQLite"),
            DatabaseType::PostgreSQL => write!(f, "PostgreSQL"),
            DatabaseType::MySQL => write!(f, "MySQL"),
        }
    }
}

impl DatabaseType {
    pub fn from_str(s: &str) -> Result<Self, String> {
        match s {
            "SQLite" => Ok(DatabaseType::SQLite),
            "PostgreSQL" => Ok(DatabaseType::PostgreSQL),
            "MySQL" => Ok(DatabaseType::MySQL),
            _ => Err(format!("Unknown database type: {}", s)),
        }
    }
}

/// Metadata about a database table.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TableMetadata {
    /// Table name
    pub name: String,
    /// Schema name (if applicable, None for SQLite)
    pub schema: Option<String>,
    /// Table type (table, view, etc.)
    pub table_type: TableType,
    /// Table comment/description (if available)
    pub comment: Option<String>,
    /// Estimated row count
    pub row_count: Option<i64>,
}

/// Type of table.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TableType {
    /// Regular table
    Table,
    /// View
    View,
    /// Materialized view
    MaterializedView,
}

/// Metadata about a table column.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColumnMetadata {
    /// Column name
    pub name: String,
    /// Table name this column belongs to
    pub table_name: String,
    /// Column data type
    pub data_type: String,
    /// Whether the column is nullable
    pub is_nullable: bool,
    /// Whether this is a primary key column
    pub is_primary_key: bool,
    /// Default value (if any)
    pub default_value: Option<String>,
    /// Column comment/description (if available)
    pub comment: Option<String>,
    /// Column position in the table
    pub ordinal_position: i32,
}

/// Metadata about a table constraint.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConstraintMetadata {
    /// Constraint name
    pub name: String,
    /// Table name this constraint belongs to
    pub table_name: String,
    /// Type of constraint
    pub constraint_type: ConstraintType,
    /// Columns involved in the constraint
    pub columns: Vec<String>,
    /// Referenced table (for foreign keys)
    pub referenced_table: Option<String>,
    /// Referenced columns (for foreign keys)
    pub referenced_columns: Option<Vec<String>>,
}

/// Type of constraint.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ConstraintType {
    /// Primary key constraint
    PrimaryKey,
    /// Foreign key constraint
    ForeignKey,
    /// Unique constraint
    Unique,
    /// Check constraint
    Check,
}

/// Metadata about a table index.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexMetadata {
    /// Index name
    pub name: String,
    /// Table name this index belongs to
    pub table_name: String,
    /// Whether the index is unique
    pub is_unique: bool,
    /// Columns included in the index
    pub columns: Vec<String>,
    /// Whether this is a primary key index
    pub is_primary: bool,
}

/// Metadata about a relationship between tables.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelationshipMetadata {
    /// Unique identifier for this relationship
    pub id: String,
    /// Source table name
    pub from_table: String,
    /// Source column name
    pub from_column: String,
    /// Target table name
    pub to_table: String,
    /// Target column name
    pub to_column: String,
    /// Whether this is an explicit foreign key or inferred
    pub is_explicit: bool,
    /// Relationship type
    pub relationship_type: RelationshipType,
    /// Confidence score for inferred relationships (0.0 - 1.0)
    pub confidence: Option<f32>,
}

/// Type of relationship between tables.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RelationshipType {
    /// One-to-one relationship
    OneToOne,
    /// One-to-many relationship
    OneToMany,
    /// Many-to-one relationship
    ManyToOne,
    /// Many-to-many relationship (via junction table)
    ManyToMany,
}

/// Lightweight statistics about a table.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TableStats {
    /// Table name
    pub table_name: String,
    /// Total number of rows
    pub row_count: i64,
    /// Approximate size in bytes (if available)
    pub size_bytes: Option<i64>,
    /// When the table was last modified (if available)
    pub last_modified: Option<String>,
}

/// Lightweight statistics about a column.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColumnStats {
    /// Table name
    pub table_name: String,
    /// Column name
    pub column_name: String,
    /// Number of null values
    pub null_count: i64,
    /// Number of distinct values (if available)
    pub distinct_count: Option<i64>,
    /// Minimum value (if applicable)
    pub min_value: Option<String>,
    /// Maximum value (if applicable)
    pub max_value: Option<String>,
}
