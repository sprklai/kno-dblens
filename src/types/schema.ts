/**
 * Database schema type definitions.
 * These types mirror the Rust metadata structures from src-tauri/src/database/metadata.rs
 */

export type DatabaseType = "SQLite" | "PostgreSQL" | "MySQL";

export type TableType = "Table" | "View" | "MaterializedView";

export type ConstraintType = "PrimaryKey" | "ForeignKey" | "Unique" | "Check";

export type RelationshipType = "OneToOne" | "OneToMany" | "ManyToOne" | "ManyToMany";

/**
 * Metadata about a database table.
 */
export interface TableMetadata {
    /** Table name */
    name: string;
    /** Schema name (if applicable, null for SQLite) */
    schema: string | null;
    /** Table type (table, view, etc.) */
    table_type: TableType;
    /** Table comment/description (if available) */
    comment: string | null;
    /** Estimated row count */
    row_count: number | null;
}

/**
 * Metadata about a table column.
 */
export interface ColumnMetadata {
    /** Column name */
    name: string;
    /** Table name this column belongs to */
    table_name: string;
    /** Column data type */
    data_type: string;
    /** Whether the column is nullable */
    is_nullable: boolean;
    /** Whether this is a primary key column */
    is_primary_key: boolean;
    /** Default value (if any) */
    default_value: string | null;
    /** Column comment/description (if available) */
    comment: string | null;
    /** Column position in the table */
    ordinal_position: number;
}

/**
 * Metadata about a table constraint.
 */
export interface ConstraintMetadata {
    /** Constraint name */
    name: string;
    /** Table name this constraint belongs to */
    table_name: string;
    /** Type of constraint */
    constraint_type: ConstraintType;
    /** Columns involved in the constraint */
    columns: string[];
    /** Referenced table (for foreign keys) */
    referenced_table: string | null;
    /** Referenced columns (for foreign keys) */
    referenced_columns: string[] | null;
}

/**
 * Metadata about a table index.
 */
export interface IndexMetadata {
    /** Index name */
    name: string;
    /** Table name this index belongs to */
    table_name: string;
    /** Whether the index is unique */
    is_unique: boolean;
    /** Columns included in the index */
    columns: string[];
    /** Whether this is a primary key index */
    is_primary: boolean;
}

/**
 * Metadata about a relationship between tables.
 */
export interface RelationshipMetadata {
    /** Unique identifier for this relationship */
    id: string;
    /** Source table name */
    from_table: string;
    /** Source column name */
    from_column: string;
    /** Target table name */
    to_table: string;
    /** Target column name */
    to_column: string;
    /** Whether this is an explicit foreign key or inferred */
    is_explicit: boolean;
    /** Relationship type */
    relationship_type: RelationshipType;
    /** Confidence score for inferred relationships (0.0 - 1.0) */
    confidence: number | null;
}

/**
 * Lightweight statistics about a table.
 */
export interface TableStats {
    /** Table name */
    table_name: string;
    /** Total number of rows */
    row_count: number;
    /** Approximate size in bytes (if available) */
    size_bytes: number | null;
    /** When the table was last modified (if available) */
    last_modified: string | null;
}

/**
 * Lightweight statistics about a column.
 */
export interface ColumnStats {
    /** Table name */
    table_name: string;
    /** Column name */
    column_name: string;
    /** Number of null values */
    null_count: number;
    /** Number of distinct values (if available) */
    distinct_count: number | null;
    /** Minimum value (if applicable) */
    min_value: string | null;
    /** Maximum value (if applicable) */
    max_value: string | null;
}

/**
 * Complete schema snapshot.
 */
export interface SchemaSnapshot {
    /** All tables in the schema */
    tables: TableMetadata[];
    /** All columns in the schema */
    columns: ColumnMetadata[];
    /** All indexes in the schema */
    indexes: IndexMetadata[];
    /** All relationships in the schema */
    relationships: RelationshipMetadata[];
    /** Table statistics */
    table_stats: TableStats[];
}

/**
 * Detailed table information including all metadata.
 */
export interface TableDetails {
    /** Table metadata */
    table: TableMetadata;
    /** Columns in this table */
    columns: ColumnMetadata[];
    /** Indexes on this table */
    indexes: IndexMetadata[];
    /** Outgoing relationships (from this table) */
    outgoing_relationships: RelationshipMetadata[];
    /** Incoming relationships (to this table) */
    incoming_relationships: RelationshipMetadata[];
    /** Table statistics */
    stats: TableStats | null;
}

/**
 * Search filter options for schema tree.
 */
export interface SchemaFilter {
    /** Search query */
    query: string;
    /** Filter by entity types */
    entityTypes: ("table" | "view" | "index")[];
    /** Show only tables with relationships */
    onlyWithRelationships: boolean;
}
