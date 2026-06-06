//! Schema snapshot structures.
//!
//! This module defines enriched schema representations that include
//! inferred metadata beyond raw database introspection.

use serde::{Deserialize, Serialize};

use crate::database::metadata::*;

/// A complete snapshot of an analyzed database schema.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaSnapshot {
    /// Type of database
    pub database_type: DatabaseType,
    /// Enriched table metadata
    pub tables: Vec<EnrichedTableMetadata>,
    /// All relationships (explicit and inferred)
    pub relationships: Vec<RelationshipMetadata>,
    /// Detected naming convention
    pub naming_convention: NamingConvention,
    /// Schema patterns detected
    pub patterns_detected: Vec<SchemaPattern>,
    /// When this snapshot was created
    pub created_at: String,
}

/// Enriched table metadata with inferred role and semantics.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnrichedTableMetadata {
    /// Base table metadata
    pub metadata: TableMetadata,
    /// Inferred table role
    pub role: TableRole,
    /// Enriched column metadata
    pub columns: Vec<EnrichedColumnMetadata>,
    /// Table constraints
    pub constraints: Vec<ConstraintMetadata>,
    /// Table indexes
    pub indexes: Vec<IndexMetadata>,
    /// Table statistics (if available)
    pub stats: Option<TableStats>,
}

/// Enriched column metadata with semantic type inference.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnrichedColumnMetadata {
    /// Base column metadata
    pub metadata: ColumnMetadata,
    /// Inferred semantic type
    pub semantic_type: ColumnSemanticType,
    /// Whether this is a foreign key
    pub is_foreign_key: bool,
    /// Column statistics (if available)
    pub stats: Option<ColumnStats>,
}

/// Inferred role of a table in the database schema.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TableRole {
    /// Transactional data (main business entities)
    Transactional,
    /// Configuration/settings data
    Configuration,
    /// Audit/logging data
    Audit,
    /// Junction table (many-to-many relationship)
    Junction,
    /// Historical/archive data
    Historical,
    /// Unknown/unclassified
    Unknown,
}

impl std::fmt::Display for TableRole {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TableRole::Transactional => write!(f, "Transactional"),
            TableRole::Configuration => write!(f, "Configuration"),
            TableRole::Audit => write!(f, "Audit"),
            TableRole::Junction => write!(f, "Junction"),
            TableRole::Historical => write!(f, "Historical"),
            TableRole::Unknown => write!(f, "Unknown"),
        }
    }
}

/// Semantic type of a column beyond its data type.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ColumnSemanticType {
    /// Primary key column
    PrimaryKey,
    /// Foreign key column
    ForeignKey,
    /// Creation timestamp
    CreatedTimestamp,
    /// Update timestamp
    UpdatedTimestamp,
    /// Deletion timestamp (soft delete)
    DeletedTimestamp,
    /// Soft delete flag
    SoftDeleteFlag,
    /// Status/enum column
    StatusEnum,
    /// User tracking column (created_by, updated_by, etc.)
    UserTracking,
    /// Regular column
    Regular,
}

impl std::fmt::Display for ColumnSemanticType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ColumnSemanticType::PrimaryKey => write!(f, "Primary Key"),
            ColumnSemanticType::ForeignKey => write!(f, "Foreign Key"),
            ColumnSemanticType::CreatedTimestamp => write!(f, "Created Timestamp"),
            ColumnSemanticType::UpdatedTimestamp => write!(f, "Updated Timestamp"),
            ColumnSemanticType::DeletedTimestamp => write!(f, "Deleted Timestamp"),
            ColumnSemanticType::SoftDeleteFlag => write!(f, "Soft Delete Flag"),
            ColumnSemanticType::StatusEnum => write!(f, "Status/Enum"),
            ColumnSemanticType::UserTracking => write!(f, "User Tracking"),
            ColumnSemanticType::Regular => write!(f, "Regular"),
        }
    }
}

/// Detected naming convention in the schema.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NamingConvention {
    /// Case style used for table and column names
    pub case_style: CaseStyle,
    /// Whether tables are named in plural or singular
    pub table_plurality: TablePlurality,
    /// Timestamp column naming pattern
    pub timestamp_pattern: TimestampPattern,
}

/// Case style for identifiers.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CaseStyle {
    /// snake_case
    SnakeCase,
    /// camelCase
    CamelCase,
    /// PascalCase
    PascalCase,
    /// Mixed or inconsistent
    Mixed,
}

impl std::fmt::Display for CaseStyle {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CaseStyle::SnakeCase => write!(f, "snake_case"),
            CaseStyle::CamelCase => write!(f, "camelCase"),
            CaseStyle::PascalCase => write!(f, "PascalCase"),
            CaseStyle::Mixed => write!(f, "Mixed"),
        }
    }
}

/// Table naming plurality.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TablePlurality {
    /// Tables are named in plural (e.g., "users")
    Plural,
    /// Tables are named in singular (e.g., "user")
    Singular,
    /// Mixed or inconsistent
    Mixed,
}

impl std::fmt::Display for TablePlurality {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TablePlurality::Plural => write!(f, "Plural"),
            TablePlurality::Singular => write!(f, "Singular"),
            TablePlurality::Mixed => write!(f, "Mixed"),
        }
    }
}

/// Timestamp column naming pattern.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TimestampPattern {
    /// *_at pattern (e.g., created_at, updated_at)
    SuffixAt,
    /// *_date pattern (e.g., created_date, updated_date)
    SuffixDate,
    /// *_time pattern (e.g., created_time, updated_time)
    SuffixTime,
    /// Mixed or inconsistent
    Mixed,
}

impl std::fmt::Display for TimestampPattern {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TimestampPattern::SuffixAt => write!(f, "*_at"),
            TimestampPattern::SuffixDate => write!(f, "*_date"),
            TimestampPattern::SuffixTime => write!(f, "*_time"),
            TimestampPattern::Mixed => write!(f, "Mixed"),
        }
    }
}

/// Common schema patterns detected.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SchemaPattern {
    /// Soft delete pattern (deleted_at or is_deleted columns)
    SoftDeletes,
    /// Timestamp tracking (created_at, updated_at)
    Timestamps,
    /// User tracking (created_by, updated_by)
    UserTracking,
    /// Versioning pattern (version column)
    Versioning,
}

impl std::fmt::Display for SchemaPattern {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SchemaPattern::SoftDeletes => write!(f, "Soft Deletes"),
            SchemaPattern::Timestamps => write!(f, "Timestamps"),
            SchemaPattern::UserTracking => write!(f, "User Tracking"),
            SchemaPattern::Versioning => write!(f, "Versioning"),
        }
    }
}
