//! Database metadata structures.
//!
//! This module defines the core metadata structures used to represent
//! database schema information in a database-agnostic way.
//!
//! # Architecture
//!
//! The metadata layer supports both relational databases (SQLite, PostgreSQL, MySQL)
//! and document databases (MongoDB). Key abstractions:
//!
//! - **DatabaseType**: Identifies the specific database system
//! - **DatabaseParadigm**: Categorizes databases by their fundamental paradigm
//! - **ContainerMetadata**: Unified abstraction for tables (relational) and collections (document)
//! - **ContainerStructure**: Unified abstraction for columns (relational) and fields (document)

use serde::{Deserialize, Serialize};

// ============================================================================
// Database Type and Paradigm
// ============================================================================

/// Represents the type of database provider.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DatabaseType {
    /// SQLite database
    SQLite,
    /// PostgreSQL database
    PostgreSQL,
    /// MySQL database
    MySQL,
    /// MongoDB database
    MongoDB,
}

impl std::fmt::Display for DatabaseType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DatabaseType::SQLite => write!(f, "SQLite"),
            DatabaseType::PostgreSQL => write!(f, "PostgreSQL"),
            DatabaseType::MySQL => write!(f, "MySQL"),
            DatabaseType::MongoDB => write!(f, "MongoDB"),
        }
    }
}

impl DatabaseType {
    /// Parse a database type from a string.
    pub fn from_str(s: &str) -> Result<Self, String> {
        match s {
            "SQLite" => Ok(DatabaseType::SQLite),
            "PostgreSQL" => Ok(DatabaseType::PostgreSQL),
            "MySQL" => Ok(DatabaseType::MySQL),
            "MongoDB" => Ok(DatabaseType::MongoDB),
            _ => Err(format!("Unknown database type: {}", s)),
        }
    }

    /// Get the paradigm for this database type.
    ///
    /// This distinguishes between relational databases (tables, columns, SQL)
    /// and document databases (collections, fields, schema-less).
    pub fn paradigm(&self) -> DatabaseParadigm {
        match self {
            DatabaseType::SQLite => DatabaseParadigm::Relational,
            DatabaseType::PostgreSQL => DatabaseParadigm::Relational,
            DatabaseType::MySQL => DatabaseParadigm::Relational,
            DatabaseType::MongoDB => DatabaseParadigm::Document,
        }
    }

    /// Check if this database type is relational.
    pub fn is_relational(&self) -> bool {
        self.paradigm() == DatabaseParadigm::Relational
    }

    /// Check if this database type is document-based.
    pub fn is_document(&self) -> bool {
        self.paradigm() == DatabaseParadigm::Document
    }
}

/// Database paradigm - distinguishes fundamental database architectures.
///
/// This enum categorizes databases by their core paradigm, which affects
/// how schema information is structured and queried.
///
/// # Note
///
/// This is separate from frontend's `DatabaseCategory` which is used for
/// UI grouping (Local, PostgreSQL, MySQL, Document). This enum represents
/// the fundamental database paradigm.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DatabaseParadigm {
    /// Relational databases with fixed schemas (SQLite, PostgreSQL, MySQL)
    Relational,
    /// Document databases with flexible schemas (MongoDB, CouchDB)
    Document,
    /// Key-value stores (Redis) - future support
    KeyValue,
    /// Search engines (Elasticsearch) - future support
    Search,
    /// Graph databases (Neo4j) - future support
    Graph,
    /// Time-series databases (InfluxDB) - future support
    TimeSeries,
}

impl std::fmt::Display for DatabaseParadigm {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DatabaseParadigm::Relational => write!(f, "Relational"),
            DatabaseParadigm::Document => write!(f, "Document"),
            DatabaseParadigm::KeyValue => write!(f, "Key-Value"),
            DatabaseParadigm::Search => write!(f, "Search"),
            DatabaseParadigm::Graph => write!(f, "Graph"),
            DatabaseParadigm::TimeSeries => write!(f, "Time-Series"),
        }
    }
}

// ============================================================================
// Relational Database Metadata (Tables, Columns)
// ============================================================================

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

// ============================================================================
// Container Abstraction (Tables + Collections)
// ============================================================================

/// Unified container metadata for tables (relational) and collections (document).
///
/// This abstraction allows the application to work with both relational tables
/// and document collections through a single interface.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ContainerMetadata {
    /// Relational table metadata
    Table(TableMetadata),
    /// Document collection metadata
    Collection(CollectionMetadata),
}

impl ContainerMetadata {
    /// Get the container name.
    pub fn name(&self) -> &str {
        match self {
            ContainerMetadata::Table(t) => &t.name,
            ContainerMetadata::Collection(c) => &c.name,
        }
    }

    /// Check if this is a table.
    pub fn is_table(&self) -> bool {
        matches!(self, ContainerMetadata::Table(_))
    }

    /// Check if this is a collection.
    pub fn is_collection(&self) -> bool {
        matches!(self, ContainerMetadata::Collection(_))
    }

    /// Get the estimated row/document count.
    pub fn estimated_count(&self) -> Option<i64> {
        match self {
            ContainerMetadata::Table(t) => t.row_count,
            ContainerMetadata::Collection(c) => c.estimated_document_count,
        }
    }
}

// ============================================================================
// Document Database Metadata (Collections, Fields)
// ============================================================================

/// Metadata about a MongoDB collection.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CollectionMetadata {
    /// Collection name
    pub name: String,
    /// Database name
    pub database: String,
    /// Type of collection
    pub collection_type: CollectionType,
    /// Estimated number of documents
    pub estimated_document_count: Option<i64>,
    /// Size of collection in bytes
    pub size_bytes: Option<i64>,
    /// Average document size in bytes
    pub avg_document_size: Option<i64>,
    /// Whether this is a capped collection
    pub is_capped: bool,
    /// Maximum size for capped collections
    pub capped_max_size: Option<i64>,
    /// Maximum documents for capped collections
    pub capped_max_documents: Option<i64>,
    /// JSON schema validation rules (if defined)
    pub validation_rules: Option<ValidationRules>,
    /// Collection comment/description
    pub comment: Option<String>,
}

impl CollectionMetadata {
    /// Create a new collection metadata with minimal required fields.
    pub fn new(name: impl Into<String>, database: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            database: database.into(),
            collection_type: CollectionType::Collection,
            estimated_document_count: None,
            size_bytes: None,
            avg_document_size: None,
            is_capped: false,
            capped_max_size: None,
            capped_max_documents: None,
            validation_rules: None,
            comment: None,
        }
    }
}

/// Type of MongoDB collection.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CollectionType {
    /// Regular collection
    Collection,
    /// View (aggregation pipeline)
    View,
    /// Time-series collection
    TimeSeries,
    /// Capped collection
    Capped,
}

impl std::fmt::Display for CollectionType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CollectionType::Collection => write!(f, "Collection"),
            CollectionType::View => write!(f, "View"),
            CollectionType::TimeSeries => write!(f, "Time-Series"),
            CollectionType::Capped => write!(f, "Capped"),
        }
    }
}

/// JSON schema validation rules for a MongoDB collection.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValidationRules {
    /// JSON schema validator
    pub validator: Option<serde_json::Value>,
    /// Validation level (off, moderate, strict)
    pub validation_level: Option<String>,
    /// Validation action (warn, error)
    pub validation_action: Option<String>,
}

// ============================================================================
// Container Structure Abstraction (Columns + Fields)
// ============================================================================

/// Unified container structure for columns (relational) and fields (document).
///
/// This abstraction allows the application to work with both relational columns
/// and document fields through a single interface.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ContainerStructure {
    /// Relational structure with columns and constraints
    Relational {
        /// Table columns
        columns: Vec<ColumnMetadata>,
        /// Table constraints
        constraints: Vec<ConstraintMetadata>,
    },
    /// Document structure with fields and schema inference
    Document {
        /// Collection fields
        fields: Vec<FieldMetadata>,
        /// Sample document for display
        sample_document: Option<serde_json::Value>,
        /// Schema inference results
        schema_inference: SchemaInference,
    },
}

impl ContainerStructure {
    /// Check if this is a relational structure.
    pub fn is_relational(&self) -> bool {
        matches!(self, ContainerStructure::Relational { .. })
    }

    /// Check if this is a document structure.
    pub fn is_document(&self) -> bool {
        matches!(self, ContainerStructure::Document { .. })
    }
}

// ============================================================================
// Document Field Metadata
// ============================================================================

/// Metadata about a field in a MongoDB collection.
///
/// Unlike relational columns which have a fixed type, document fields can have
/// multiple types across different documents. This struct captures the observed
/// types and patterns in a collection.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FieldMetadata {
    /// Field name (supports dot notation for nested fields)
    pub name: String,
    /// Collection name this field belongs to
    pub collection_name: String,
    /// All observed BSON types for this field
    pub data_types: Vec<BsonType>,
    /// Percentage of documents containing this field (0.0 - 100.0)
    pub presence_percentage: f64,
    /// Whether this field is indexed
    pub is_indexed: bool,
    /// Types of indexes on this field
    pub index_types: Vec<String>,
    /// Whether this field contains arrays
    pub is_array: bool,
    /// Statistics for array fields
    pub array_stats: Option<ArrayStats>,
    /// Whether this field contains embedded documents
    pub is_embedded_document: bool,
    /// Nested field names (for embedded documents)
    pub nested_fields: Option<Vec<String>>,
    /// Sample values from the collection
    pub sample_values: Vec<serde_json::Value>,
    /// Whether this field appears to be a reference to another collection
    pub is_reference: bool,
    /// Target collection name for references
    pub reference_target: Option<String>,
}

impl FieldMetadata {
    /// Create a new field metadata with minimal required fields.
    pub fn new(name: impl Into<String>, collection_name: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            collection_name: collection_name.into(),
            data_types: Vec::new(),
            presence_percentage: 0.0,
            is_indexed: false,
            index_types: Vec::new(),
            is_array: false,
            array_stats: None,
            is_embedded_document: false,
            nested_fields: None,
            sample_values: Vec::new(),
            is_reference: false,
            reference_target: None,
        }
    }

    /// Check if this field has multiple types.
    pub fn is_polymorphic(&self) -> bool {
        self.data_types.len() > 1
    }

    /// Get the primary (most common) type.
    pub fn primary_type(&self) -> Option<&BsonType> {
        self.data_types.first()
    }
}

/// BSON data types supported by MongoDB.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BsonType {
    /// 64-bit floating point
    Double,
    /// UTF-8 string
    String,
    /// Embedded document
    Object,
    /// Array
    Array,
    /// Binary data
    BinData,
    /// ObjectId (12-byte identifier)
    ObjectId,
    /// Boolean
    Bool,
    /// UTC datetime
    Date,
    /// Null value
    Null,
    /// Regular expression
    Regex,
    /// JavaScript code
    JavaScript,
    /// 32-bit integer
    Int32,
    /// 64-bit integer
    Int64,
    /// 128-bit decimal
    Decimal128,
    /// Timestamp (internal MongoDB type)
    Timestamp,
    /// Minimum key (internal sort value)
    MinKey,
    /// Maximum key (internal sort value)
    MaxKey,
    /// Undefined (deprecated)
    Undefined,
}

impl std::fmt::Display for BsonType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            BsonType::Double => write!(f, "Double"),
            BsonType::String => write!(f, "String"),
            BsonType::Object => write!(f, "Object"),
            BsonType::Array => write!(f, "Array"),
            BsonType::BinData => write!(f, "BinData"),
            BsonType::ObjectId => write!(f, "ObjectId"),
            BsonType::Bool => write!(f, "Bool"),
            BsonType::Date => write!(f, "Date"),
            BsonType::Null => write!(f, "Null"),
            BsonType::Regex => write!(f, "Regex"),
            BsonType::JavaScript => write!(f, "JavaScript"),
            BsonType::Int32 => write!(f, "Int32"),
            BsonType::Int64 => write!(f, "Int64"),
            BsonType::Decimal128 => write!(f, "Decimal128"),
            BsonType::Timestamp => write!(f, "Timestamp"),
            BsonType::MinKey => write!(f, "MinKey"),
            BsonType::MaxKey => write!(f, "MaxKey"),
            BsonType::Undefined => write!(f, "Undefined"),
        }
    }
}

/// Statistics for array fields in MongoDB collections.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArrayStats {
    /// Minimum observed array length
    pub min_length: usize,
    /// Maximum observed array length
    pub max_length: usize,
    /// Average array length
    pub avg_length: f64,
    /// Types of elements found in arrays
    pub element_types: Vec<BsonType>,
}

/// Schema inference results for a MongoDB collection.
///
/// MongoDB collections are schema-less, so we infer the schema by sampling
/// documents and analyzing field patterns.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaInference {
    /// Number of documents sampled for inference
    pub documents_sampled: usize,
    /// Confidence score for the inferred schema (0.0 - 1.0)
    pub confidence_score: f64,
    /// Whether the collection has a consistent schema
    pub is_consistent: bool,
    /// Detected document types (for polymorphic collections)
    pub document_types: Vec<DocumentTypeDefinition>,
}

impl Default for SchemaInference {
    fn default() -> Self {
        Self {
            documents_sampled: 0,
            confidence_score: 0.0,
            is_consistent: true,
            document_types: Vec::new(),
        }
    }
}

/// A document type definition for polymorphic collections.
///
/// Some collections store different types of documents. This struct
/// represents one such type pattern.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentTypeDefinition {
    /// Name/identifier for this document type
    pub name: String,
    /// Field names that define this type
    pub defining_fields: Vec<String>,
    /// Percentage of documents matching this type
    pub percentage: f64,
    /// Sample document of this type
    pub sample_document: Option<serde_json::Value>,
}

// ============================================================================
// Relational Column Metadata
// ============================================================================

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

/// Cardinality of a relationship.
///
/// NOTE: No serde rename_all - keep PascalCase to match frontend TypeScript types.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Cardinality {
    /// One-to-one relationship
    OneToOne,
    /// One-to-many relationship
    OneToMany,
    /// Many-to-one relationship
    ManyToOne,
    /// Many-to-many relationship
    ManyToMany,
}

impl From<RelationshipType> for Cardinality {
    fn from(rt: RelationshipType) -> Self {
        match rt {
            RelationshipType::OneToOne => Cardinality::OneToOne,
            RelationshipType::OneToMany => Cardinality::OneToMany,
            RelationshipType::ManyToOne => Cardinality::ManyToOne,
            RelationshipType::ManyToMany => Cardinality::ManyToMany,
        }
    }
}

// ============================================================================
// Document Database Relationship Metadata
// ============================================================================

/// Metadata about a relationship in a MongoDB collection.
///
/// Unlike relational databases with explicit foreign keys, MongoDB relationships
/// are typically:
/// - Manual references (storing ObjectId of related document)
/// - DBRef (standardized reference format)
/// - Embedded documents (denormalized)
/// - Array references (many-to-many)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentRelationshipMetadata {
    /// Source collection name
    pub from_collection: String,
    /// Target collection name
    pub to_collection: String,
    /// Type of document relationship
    pub relationship_type: DocumentRelationshipType,
    /// Field path containing the reference (dot notation for nested)
    pub field_path: String,
    /// Confidence score for inferred relationships (0.0 - 1.0)
    pub confidence: f64,
    /// Relationship cardinality
    pub cardinality: Cardinality,
    /// Embedded relationship details (if applicable)
    pub embedded: Option<EmbeddedRelationship>,
}

impl DocumentRelationshipMetadata {
    /// Create a new manual reference relationship.
    pub fn manual_reference(
        from_collection: impl Into<String>,
        to_collection: impl Into<String>,
        field_path: impl Into<String>,
        cardinality: Cardinality,
        confidence: f64,
    ) -> Self {
        Self {
            from_collection: from_collection.into(),
            to_collection: to_collection.into(),
            relationship_type: DocumentRelationshipType::ManualReference,
            field_path: field_path.into(),
            confidence,
            cardinality,
            embedded: None,
        }
    }

    /// Create a new embedded relationship.
    pub fn embedded(
        from_collection: impl Into<String>,
        field_path: impl Into<String>,
        structure: EmbeddedStructure,
    ) -> Self {
        let cardinality = match structure {
            EmbeddedStructure::Single => Cardinality::OneToOne,
            EmbeddedStructure::Array => Cardinality::OneToMany,
        };
        Self {
            from_collection: from_collection.into(),
            to_collection: String::new(), // Embedded docs don't have a target collection
            relationship_type: DocumentRelationshipType::Embedded,
            field_path: field_path.into(),
            confidence: 1.0, // Embedded relationships are always certain
            cardinality,
            embedded: Some(EmbeddedRelationship {
                structure,
                avg_embedded_count: None,
            }),
        }
    }
}

/// Type of relationship in a MongoDB collection.
///
/// NOTE: No serde rename_all - keep PascalCase to match frontend TypeScript types.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DocumentRelationshipType {
    /// Manual reference (field stores ObjectId)
    ManualReference,
    /// MongoDB DBRef format
    DbRef,
    /// Embedded document(s)
    Embedded,
    /// Array of ObjectIds (many-to-many)
    ArrayReference,
}

impl std::fmt::Display for DocumentRelationshipType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DocumentRelationshipType::ManualReference => write!(f, "Manual Reference"),
            DocumentRelationshipType::DbRef => write!(f, "DBRef"),
            DocumentRelationshipType::Embedded => write!(f, "Embedded"),
            DocumentRelationshipType::ArrayReference => write!(f, "Array Reference"),
        }
    }
}

/// Details about an embedded relationship.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmbeddedRelationship {
    /// Structure of the embedded document(s)
    pub structure: EmbeddedStructure,
    /// Average number of embedded documents (for arrays)
    pub avg_embedded_count: Option<f64>,
}

/// Structure of embedded documents.
///
/// NOTE: No serde rename_all - keep PascalCase to match frontend TypeScript types.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum EmbeddedStructure {
    /// Single embedded document
    Single,
    /// Array of embedded documents
    Array,
}

impl std::fmt::Display for EmbeddedStructure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            EmbeddedStructure::Single => write!(f, "Single"),
            EmbeddedStructure::Array => write!(f, "Array"),
        }
    }
}

// ============================================================================
// Statistics
// ============================================================================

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

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    // ========================================================================
    // DatabaseType and DatabaseParadigm Tests
    // ========================================================================

    #[test]
    fn test_database_type_from_str() {
        assert_eq!(DatabaseType::from_str("SQLite").unwrap(), DatabaseType::SQLite);
        assert_eq!(DatabaseType::from_str("PostgreSQL").unwrap(), DatabaseType::PostgreSQL);
        assert_eq!(DatabaseType::from_str("MySQL").unwrap(), DatabaseType::MySQL);
        assert_eq!(DatabaseType::from_str("MongoDB").unwrap(), DatabaseType::MongoDB);
        assert!(DatabaseType::from_str("Unknown").is_err());
    }

    #[test]
    fn test_database_type_display() {
        assert_eq!(DatabaseType::SQLite.to_string(), "SQLite");
        assert_eq!(DatabaseType::PostgreSQL.to_string(), "PostgreSQL");
        assert_eq!(DatabaseType::MySQL.to_string(), "MySQL");
        assert_eq!(DatabaseType::MongoDB.to_string(), "MongoDB");
    }

    #[test]
    fn test_database_type_paradigm() {
        assert_eq!(DatabaseType::SQLite.paradigm(), DatabaseParadigm::Relational);
        assert_eq!(DatabaseType::PostgreSQL.paradigm(), DatabaseParadigm::Relational);
        assert_eq!(DatabaseType::MySQL.paradigm(), DatabaseParadigm::Relational);
        assert_eq!(DatabaseType::MongoDB.paradigm(), DatabaseParadigm::Document);
    }

    #[test]
    fn test_database_type_is_relational() {
        assert!(DatabaseType::SQLite.is_relational());
        assert!(DatabaseType::PostgreSQL.is_relational());
        assert!(DatabaseType::MySQL.is_relational());
        assert!(!DatabaseType::MongoDB.is_relational());
    }

    #[test]
    fn test_database_type_is_document() {
        assert!(!DatabaseType::SQLite.is_document());
        assert!(!DatabaseType::PostgreSQL.is_document());
        assert!(!DatabaseType::MySQL.is_document());
        assert!(DatabaseType::MongoDB.is_document());
    }

    #[test]
    fn test_database_paradigm_display() {
        assert_eq!(DatabaseParadigm::Relational.to_string(), "Relational");
        assert_eq!(DatabaseParadigm::Document.to_string(), "Document");
        assert_eq!(DatabaseParadigm::KeyValue.to_string(), "Key-Value");
        assert_eq!(DatabaseParadigm::Search.to_string(), "Search");
        assert_eq!(DatabaseParadigm::Graph.to_string(), "Graph");
        assert_eq!(DatabaseParadigm::TimeSeries.to_string(), "Time-Series");
    }

    // ========================================================================
    // ContainerMetadata Tests
    // ========================================================================

    #[test]
    fn test_container_metadata_table() {
        let table = TableMetadata {
            name: "users".to_string(),
            schema: Some("public".to_string()),
            table_type: TableType::Table,
            comment: None,
            row_count: Some(1000),
        };
        let container = ContainerMetadata::Table(table);

        assert_eq!(container.name(), "users");
        assert!(container.is_table());
        assert!(!container.is_collection());
        assert_eq!(container.estimated_count(), Some(1000));
    }

    #[test]
    fn test_container_metadata_collection() {
        let collection = CollectionMetadata::new("orders", "mydb");
        let container = ContainerMetadata::Collection(collection);

        assert_eq!(container.name(), "orders");
        assert!(!container.is_table());
        assert!(container.is_collection());
        assert_eq!(container.estimated_count(), None);
    }

    // ========================================================================
    // CollectionMetadata Tests
    // ========================================================================

    #[test]
    fn test_collection_metadata_new() {
        let collection = CollectionMetadata::new("products", "ecommerce");

        assert_eq!(collection.name, "products");
        assert_eq!(collection.database, "ecommerce");
        assert_eq!(collection.collection_type, CollectionType::Collection);
        assert!(!collection.is_capped);
        assert!(collection.estimated_document_count.is_none());
    }

    #[test]
    fn test_collection_type_display() {
        assert_eq!(CollectionType::Collection.to_string(), "Collection");
        assert_eq!(CollectionType::View.to_string(), "View");
        assert_eq!(CollectionType::TimeSeries.to_string(), "Time-Series");
        assert_eq!(CollectionType::Capped.to_string(), "Capped");
    }

    // ========================================================================
    // FieldMetadata Tests
    // ========================================================================

    #[test]
    fn test_field_metadata_new() {
        let field = FieldMetadata::new("email", "users");

        assert_eq!(field.name, "email");
        assert_eq!(field.collection_name, "users");
        assert!(field.data_types.is_empty());
        assert_eq!(field.presence_percentage, 0.0);
        assert!(!field.is_indexed);
        assert!(!field.is_array);
        assert!(!field.is_embedded_document);
        assert!(!field.is_reference);
    }

    #[test]
    fn test_field_metadata_polymorphic() {
        let mut field = FieldMetadata::new("value", "data");
        field.data_types = vec![BsonType::String, BsonType::Int32];

        assert!(field.is_polymorphic());
        assert_eq!(field.primary_type(), Some(&BsonType::String));
    }

    #[test]
    fn test_field_metadata_not_polymorphic() {
        let mut field = FieldMetadata::new("name", "users");
        field.data_types = vec![BsonType::String];

        assert!(!field.is_polymorphic());
        assert_eq!(field.primary_type(), Some(&BsonType::String));
    }

    // ========================================================================
    // BsonType Tests
    // ========================================================================

    #[test]
    fn test_bson_type_display() {
        assert_eq!(BsonType::String.to_string(), "String");
        assert_eq!(BsonType::ObjectId.to_string(), "ObjectId");
        assert_eq!(BsonType::Object.to_string(), "Object");
        assert_eq!(BsonType::Array.to_string(), "Array");
        assert_eq!(BsonType::Date.to_string(), "Date");
        assert_eq!(BsonType::Int32.to_string(), "Int32");
        assert_eq!(BsonType::Int64.to_string(), "Int64");
        assert_eq!(BsonType::Double.to_string(), "Double");
        assert_eq!(BsonType::Bool.to_string(), "Bool");
        assert_eq!(BsonType::Null.to_string(), "Null");
    }

    // ========================================================================
    // SchemaInference Tests
    // ========================================================================

    #[test]
    fn test_schema_inference_default() {
        let inference = SchemaInference::default();

        assert_eq!(inference.documents_sampled, 0);
        assert_eq!(inference.confidence_score, 0.0);
        assert!(inference.is_consistent);
        assert!(inference.document_types.is_empty());
    }

    // ========================================================================
    // ContainerStructure Tests
    // ========================================================================

    #[test]
    fn test_container_structure_relational() {
        let structure = ContainerStructure::Relational {
            columns: vec![],
            constraints: vec![],
        };

        assert!(structure.is_relational());
        assert!(!structure.is_document());
    }

    #[test]
    fn test_container_structure_document() {
        let structure = ContainerStructure::Document {
            fields: vec![],
            sample_document: None,
            schema_inference: SchemaInference::default(),
        };

        assert!(!structure.is_relational());
        assert!(structure.is_document());
    }

    // ========================================================================
    // DocumentRelationshipMetadata Tests
    // ========================================================================

    #[test]
    fn test_document_relationship_manual_reference() {
        let rel = DocumentRelationshipMetadata::manual_reference(
            "orders",
            "users",
            "userId",
            Cardinality::ManyToOne,
            0.95,
        );

        assert_eq!(rel.from_collection, "orders");
        assert_eq!(rel.to_collection, "users");
        assert_eq!(rel.relationship_type, DocumentRelationshipType::ManualReference);
        assert_eq!(rel.field_path, "userId");
        assert_eq!(rel.confidence, 0.95);
        assert_eq!(rel.cardinality, Cardinality::ManyToOne);
        assert!(rel.embedded.is_none());
    }

    #[test]
    fn test_document_relationship_embedded_single() {
        let rel = DocumentRelationshipMetadata::embedded(
            "orders",
            "shippingAddress",
            EmbeddedStructure::Single,
        );

        assert_eq!(rel.from_collection, "orders");
        assert!(rel.to_collection.is_empty());
        assert_eq!(rel.relationship_type, DocumentRelationshipType::Embedded);
        assert_eq!(rel.field_path, "shippingAddress");
        assert_eq!(rel.confidence, 1.0);
        assert_eq!(rel.cardinality, Cardinality::OneToOne);
        assert!(rel.embedded.is_some());
        assert_eq!(rel.embedded.unwrap().structure, EmbeddedStructure::Single);
    }

    #[test]
    fn test_document_relationship_embedded_array() {
        let rel = DocumentRelationshipMetadata::embedded(
            "orders",
            "items",
            EmbeddedStructure::Array,
        );

        assert_eq!(rel.cardinality, Cardinality::OneToMany);
        assert!(rel.embedded.is_some());
        assert_eq!(rel.embedded.unwrap().structure, EmbeddedStructure::Array);
    }

    #[test]
    fn test_document_relationship_type_display() {
        assert_eq!(DocumentRelationshipType::ManualReference.to_string(), "Manual Reference");
        assert_eq!(DocumentRelationshipType::DbRef.to_string(), "DBRef");
        assert_eq!(DocumentRelationshipType::Embedded.to_string(), "Embedded");
        assert_eq!(DocumentRelationshipType::ArrayReference.to_string(), "Array Reference");
    }

    #[test]
    fn test_embedded_structure_display() {
        assert_eq!(EmbeddedStructure::Single.to_string(), "Single");
        assert_eq!(EmbeddedStructure::Array.to_string(), "Array");
    }

    // ========================================================================
    // Cardinality Tests
    // ========================================================================

    #[test]
    fn test_cardinality_from_relationship_type() {
        assert_eq!(Cardinality::from(RelationshipType::OneToOne), Cardinality::OneToOne);
        assert_eq!(Cardinality::from(RelationshipType::OneToMany), Cardinality::OneToMany);
        assert_eq!(Cardinality::from(RelationshipType::ManyToOne), Cardinality::ManyToOne);
        assert_eq!(Cardinality::from(RelationshipType::ManyToMany), Cardinality::ManyToMany);
    }

    // ========================================================================
    // Serialization Tests
    // ========================================================================

    #[test]
    fn test_collection_metadata_serialization() {
        let collection = CollectionMetadata::new("test", "db");
        let json = serde_json::to_string(&collection).unwrap();

        // Verify camelCase serialization
        assert!(json.contains("\"collectionType\""));
        assert!(json.contains("\"isCapped\""));
        assert!(!json.contains("\"collection_type\""));
        assert!(!json.contains("\"is_capped\""));
    }

    #[test]
    fn test_field_metadata_serialization() {
        let field = FieldMetadata::new("test", "collection");
        let json = serde_json::to_string(&field).unwrap();

        // Verify camelCase serialization
        assert!(json.contains("\"collectionName\""));
        assert!(json.contains("\"dataTypes\""));
        assert!(json.contains("\"presencePercentage\""));
        assert!(json.contains("\"isIndexed\""));
        assert!(!json.contains("\"collection_name\""));
    }

    #[test]
    fn test_database_paradigm_serialization() {
        let paradigm = DatabaseParadigm::Document;
        let json = serde_json::to_string(&paradigm).unwrap();

        // Verify camelCase serialization
        assert_eq!(json, "\"document\"");
    }

    #[test]
    fn test_bson_type_serialization() {
        let bson_type = BsonType::ObjectId;
        let json = serde_json::to_string(&bson_type).unwrap();

        // Verify camelCase serialization
        assert_eq!(json, "\"objectId\"");
    }

    #[test]
    fn test_document_relationship_metadata_serialization() {
        let rel = DocumentRelationshipMetadata::manual_reference(
            "orders", "users", "userId", Cardinality::ManyToOne, 0.95,
        );
        let json = serde_json::to_string(&rel).unwrap();

        // Verify camelCase serialization
        assert!(json.contains("\"fromCollection\""));
        assert!(json.contains("\"toCollection\""));
        assert!(json.contains("\"relationshipType\""));
        assert!(json.contains("\"fieldPath\""));
        assert!(!json.contains("\"from_collection\""));
    }
}
