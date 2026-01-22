# Phase 4.2: Schema Commands

**Status**: ✅ **COMPLETE** (2026-01-21)

## Overview

Phase 4.2 implements the Tauri IPC commands for schema introspection and querying. These commands provide the frontend with access to database schema metadata, including tables, columns, indexes, relationships, and search functionality.

## Commands Implemented

### 1. `get_schema_metadata_command`

Retrieves complete schema metadata for a workspace.

**Signature**:

```rust
#[tauri::command]
pub async fn get_schema_metadata_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<SchemaSnapshot, String>
```

**Parameters**:

- `workspace_id`: UUID of the workspace
- `pool`: Application database pool (managed state)

**Returns**: `SchemaSnapshot` containing:

- `tables`: Array of `TableMetadata` objects
- `columns`: Array of `ColumnMetadata` objects (flattened from all tables)
- `indexes`: Array of `IndexMetadata` objects
- `relationships`: Array of `RelationshipMetadata` objects (explicit and inferred)
- `table_stats`: Array of `TableStats` objects (row counts, sizes)

**Behavior**:

1. Retrieves workspace from app database
2. Connects to target SQLite database
3. Creates `IntrospectionService` with database provider
4. Performs full schema analysis (Phase 1.3)
5. Enriches metadata with inferred semantics
6. Returns flattened schema snapshot

**Performance**: Cached at the introspection service level. Subsequent calls use fingerprint-based cache invalidation.

**Use Cases**:

- Initial schema tree population
- Relationship graph visualization
- Schema overview dashboard

---

### 2. `get_table_details_command`

Retrieves detailed information for a specific table.

**Signature**:

```rust
#[tauri::command]
pub async fn get_table_details_command(
    workspace_id: String,
    table_name: String,
    pool: State<'_, DbPool>,
) -> Result<TableDetails, String>
```

**Parameters**:

- `workspace_id`: UUID of the workspace
- `table_name`: Name of the table to retrieve

**Returns**: `TableDetails` containing:

- `table`: `TableMetadata` for the requested table
- `columns`: Array of `ColumnMetadata` for all columns in the table
- `indexes`: Array of `IndexMetadata` for all indexes on the table
- `outgoing_relationships`: Foreign keys from this table to others
- `incoming_relationships`: Foreign keys from other tables to this table
- `stats`: Optional `TableStats` (row count, size, last modified)

**Behavior**:

1. Performs full schema analysis
2. Filters for requested table
3. Separates outgoing and incoming relationships
4. Returns enriched table details

**Use Cases**:

- Table detail panel
- Column list display
- Relationship visualization for specific table

**Error Cases**:

- Table not found → Returns error with table name

---

### 3. `get_relationships_command`

Retrieves all relationships in the schema.

**Signature**:

```rust
#[tauri::command]
pub async fn get_relationships_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<Vec<RelationshipMetadata>, String>
```

**Parameters**:

- `workspace_id`: UUID of the workspace

**Returns**: Array of `RelationshipMetadata` containing:

- `from_table`: Source table name
- `from_column`: Source column name
- `to_table`: Target table name
- `to_column`: Target column name
- `constraint_name`: Optional foreign key constraint name
- `on_delete`: Delete action (CASCADE, RESTRICT, SET NULL, NO ACTION)
- `on_update`: Update action
- `is_explicit`: Boolean indicating if relationship is from foreign key or inferred
- `confidence`: Confidence score for inferred relationships (0.0-1.0)

**Behavior**:

- Returns both explicit (foreign key) and inferred relationships
- Inferred relationships detected via naming patterns (e.g., `user_id` → `users.id`)
- Confidence scores provided for inferred relationships

**Use Cases**:

- Relationship graph visualization
- Entity relationship diagram (ERD) generation
- Data lineage analysis

---

### 4. `search_schema_command`

Searches schema for tables, columns, indexes, and relationships matching a query.

**Signature**:

```rust
#[tauri::command]
pub async fn search_schema_command(
    workspace_id: String,
    query: String,
    pool: State<'_, DbPool>,
) -> Result<Vec<SearchResult>, String>
```

**Parameters**:

- `workspace_id`: UUID of the workspace
- `query`: Search query string (case-insensitive)

**Returns**: Array of `SearchResult` containing:

- `entity_type`: "table", "column", "index", or "relationship"
- `entity_id`: Unique identifier for the entity
- `name`: Display name
- `description`: Human-readable description
- `relevance_score`: Relevance score (0.0-1.0)

**Search Algorithm**:

1. **Exact Match** (score: 1.0)
   - Query exactly matches entity name

2. **Starts With** (score: 0.9)
   - Entity name starts with query

3. **Contains** (score: 0.5-0.8)
   - Entity name contains query
   - Score adjusted based on position (earlier = higher score)

4. **Fuzzy Match** (score: 0.3)
   - All query characters present in order (e.g., "usr" matches "users")

**Behavior**:

- Searches across all entity types
- Case-insensitive matching
- Results sorted by relevance score (descending)
- Returns top matches across all categories

**Use Cases**:

- Schema tree search/filter
- Quick navigation to entities
- Autocomplete for entity names

**Example Results**:

```json
[
  {
    "entity_type": "table",
    "entity_id": "users",
    "name": "users",
    "description": "Table with 8 columns",
    "relevance_score": 1.0
  },
  {
    "entity_type": "column",
    "entity_id": "posts.user_id",
    "name": "posts.user_id",
    "description": "INTEGER column in posts",
    "relevance_score": 0.85
  },
  {
    "entity_type": "relationship",
    "entity_id": "posts.user_id->users",
    "name": "posts.user_id → users.id",
    "description": "Foreign key relationship",
    "relevance_score": 0.75
  }
]
```

---

## Response Types

### SchemaSnapshot

```rust
pub struct SchemaSnapshot {
    pub tables: Vec<TableMetadata>,
    pub columns: Vec<ColumnMetadata>,
    pub indexes: Vec<IndexMetadata>,
    pub relationships: Vec<RelationshipMetadata>,
    pub table_stats: Vec<TableStats>,
}
```

### TableDetails

```rust
pub struct TableDetails {
    pub table: TableMetadata,
    pub columns: Vec<ColumnMetadata>,
    pub indexes: Vec<IndexMetadata>,
    pub outgoing_relationships: Vec<RelationshipMetadata>,
    pub incoming_relationships: Vec<RelationshipMetadata>,
    pub stats: Option<TableStats>,
}
```

### SearchResult

```rust
pub struct SearchResult {
    pub entity_type: String,
    pub entity_id: String,
    pub name: String,
    pub description: String,
    pub relevance_score: f32,
}
```

---

## Frontend Integration

### TypeScript Usage Example

```typescript
import { invoke } from "@tauri-apps/api/core";

// Get complete schema
const schema = await invoke<SchemaSnapshot>("get_schema_metadata_command", {
  workspaceId: "uuid-here",
});

// Get table details
const tableDetails = await invoke<TableDetails>("get_table_details_command", {
  workspaceId: "uuid-here",
  tableName: "users",
});

// Get all relationships
const relationships = await invoke<RelationshipMetadata[]>(
  "get_relationships_command",
  {
    workspaceId: "uuid-here",
  }
);

// Search schema
const results = await invoke<SearchResult[]>("search_schema_command", {
  workspaceId: "uuid-here",
  query: "user",
});
```

---

## Schema Introspection Features

### Table Role Inference

The introspection service automatically infers table roles:

- **Transactional**: Tables with `created_at`, `updated_at` columns
- **Configuration**: Small tables without timestamps
- **Audit**: Tables with audit trail patterns
- **Junction**: Tables with exactly two foreign key columns
- **Historical**: Tables with versioning patterns

### Column Semantic Inference

Automatically detects column semantics:

- **Primary Keys**: `id`, `uuid`, `<table>_id` patterns
- **Foreign Keys**: `<table>_id`, `<table>_uuid` patterns
- **Timestamps**: `created_at`, `updated_at`, `deleted_at`
- **Soft Deletes**: `deleted_at`, `is_deleted`
- **Status/Enum**: Columns with limited distinct values
- **User Tracking**: `created_by`, `updated_by`

### Implicit Relationship Inference

Detects relationships beyond explicit foreign keys:

- Naming pattern matching (`user_id` → `users.id`)
- Confidence scoring based on:
  - Column name similarity
  - Data type compatibility
  - Nullability constraints
  - Index presence

---

## Performance Considerations

### Caching Strategy

1. **Schema Fingerprinting**: SHA-256 hash of schema structure
2. **Fingerprint-Based Invalidation**: Cache invalidated only when schema changes
3. **In-Memory Cache**: Fast access for repeated queries
4. **Persistent Cache**: Stored in app database for cross-session reuse

### Optimization

- Schema analysis performed once per workspace session
- Subsequent calls use cached results
- Fingerprint comparison is fast (O(1))
- Search operates on cached schema snapshot

---

## Error Handling

All commands return `Result<T, String>` with descriptive errors:

- **Workspace Not Found**: "Failed to get workspace: {error}"
- **Connection Failed**: "Failed to connect to database: {error}"
- **Schema Analysis Failed**: "Failed to analyze schema: {error}"
- **Table Not Found**: "Table '{name}' not found"

---

## File Structure

**Files Created**:

- `src-tauri/src/commands/schema.rs` - All schema commands (409 lines)

**Files Modified**:

- `src-tauri/src/lib.rs` - Command registration in invoke handler

---

## Testing

### Unit Tests

Test coverage for search algorithm:

- Exact match scoring
- Starts with scoring
- Contains scoring with position adjustment
- Fuzzy match scoring
- Result sorting by relevance

### Integration Tests

1. **Schema Metadata**:
   - Complete schema retrieval
   - Correct table/column/index counts
   - Relationship detection

2. **Table Details**:
   - Correct column list
   - Outgoing/incoming relationship separation
   - Statistics accuracy

3. **Relationships**:
   - Explicit foreign keys detected
   - Implicit relationships inferred
   - Confidence scores assigned

4. **Search**:
   - Finds tables by name
   - Finds columns by name
   - Finds relationships by table/column names
   - Correct relevance scoring

---

## Dependencies

Uses existing dependencies:

- `tauri` - IPC command framework
- `serde` - Serialization
- `diesel` - App database access
- Phase 1.3 services (IntrospectionService)
- Phase 1.4 services (FingerprintService)

---

## Future Enhancements

1. **Advanced Search**:
   - Regular expression support
   - Search by data type
   - Search by constraint type
   - Search in annotations

2. **Schema Comparison**:
   - Compare two workspaces
   - Highlight schema differences
   - Migration path suggestions

3. **Schema Export**:
   - Export to JSON
   - Export to SQL DDL
   - Export to documentation formats

4. **Performance**:
   - Lazy loading for large schemas
   - Pagination for search results
   - Background schema refresh

---

## Related Documentation

- [Phase 1.3: Schema Introspection Engine](PHASE_1.3_SCHEMA_INTROSPECTION_ENGINE.md)
- [Phase 1.4: Schema Fingerprinting](PHASE_1.4_SCHEMA_FINGERPRINTING.md)
- [Phase 4.1: Database Commands](PHASE_4.1_DATABASE_COMMANDS.md)
- [Phase 3.2: Schema Explorer](PHASE_3.2_SCHEMA_EXPLORER.md)
