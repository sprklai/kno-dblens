# MongoDB Integration - Implementation Tasks

> [!NOTE]
> **What is MongoDB?** MongoDB is a document-oriented NoSQL database that stores data in flexible, JSON-like documents. Unlike relational databases with fixed schemas, MongoDB allows for schema-less design with embedded documents, arrays, and flexible field types. This integration requires significant architectural changes to support document databases alongside existing relational database support.

## Overview

MongoDB integration adds support for document-based databases, requiring new abstractions for schema-less collections, field inference, and relationship detection patterns.

### Why MongoDB Support

1. **Growing Popularity**: MongoDB is one of the most popular NoSQL databases
2. **Modern Applications**: Many modern applications use document databases
3. **Different Paradigm**: Understanding document databases requires different tools than relational
4. **Schema Inference**: Schema-less collections need intelligent inference
5. **Reference Detection**: Manual references require pattern matching instead of FK constraints

### Key Architectural Differences

| Concept        | Relational            | MongoDB (Document)                   |
| -------------- | --------------------- | ------------------------------------ |
| Container      | Table                 | Collection                           |
| Row            | Record (fixed schema) | Document (flexible schema)           |
| Column         | Column (fixed type)   | Field (multiple types)               |
| Relationships  | Foreign Keys          | Manual references / DBRef / Embedded |
| Query Language | SQL                   | MQL (MongoDB Query Language)         |
| Joins          | JOIN                  | $lookup (aggregation)                |

### Dependencies

- Requires Phase 1 (Backend Infrastructure) ✅
- Requires Phase 2 (AI Integration) ✅
- Requires Phase 3 (Frontend UI) ✅
- Requires Phase 4 (IPC Commands) ✅
- **BLOCKER**: Requires architecture refactoring for document database support

---

## Phase 7.1: Database Category Abstraction

### 7.1.1 DatabaseCategory Enum

- [ ] Design `DatabaseCategory` enum (Relational, Document, Key-value, Search, Graph, TimeSeries)
- [ ] Add category to `DatabaseType` enum
- [ ] Implement `category()` method for each `DatabaseType`
- [ ] Add Display trait implementation for UI
- [ ] Add serialization/deserialization support

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/metadata.rs` - Add DatabaseCategory enum (~50 lines)

**Code Design**:

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DatabaseCategory {
    Relational,   // SQLite, PostgreSQL, MySQL
    Document,     // MongoDB, CouchDB
    KeyValue,     // Redis (future)
    Search,       // Elasticsearch (future)
    Graph,        // Neo4j (future)
    TimeSeries,   // InfluxDB (future)
}

impl DatabaseType {
    pub fn category(&self) -> DatabaseCategory {
        match self {
            DatabaseType::SQLite => DatabaseCategory::Relational,
            DatabaseType::PostgreSQL => DatabaseCategory::Relational,
            DatabaseType::MySQL => DatabaseCategory::Relational,
            DatabaseType::MongoDB => DatabaseCategory::Document,
        }
    }
}
```

---

### 7.1.2 ContainerMetadata Abstraction

- [ ] Design `ContainerMetadata` enum (Table, Collection)
- [ ] Design `CollectionMetadata` struct for document databases
- [ ] Implement `CollectionType` enum (Collection, View, TimeSeries)
- [ ] Add MongoDB-specific fields (capped, size, validation rules)
- [ ] Implement conversion methods for backward compatibility

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/metadata.rs` - Add container types (~150 lines)

**Code Design**:

```rust
/// Container abstraction for tables and collections
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ContainerMetadata {
    Table(TableMetadata),
    Collection(CollectionMetadata),
}

/// Metadata for document-based collections
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollectionMetadata {
    pub name: String,
    pub database: String,
    pub collection_type: CollectionType,
    pub estimated_document_count: Option<i64>,
    pub size_bytes: Option<i64>,
    pub avg_document_size: Option<i64>,
    pub is_capped: bool,
    pub capped_max_size: Option<i64>,
    pub validation_rules: Option<Vec<ValidationRule>>,
    pub comment: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CollectionType {
    Collection,
    View,
    TimeSeries,
}
```

---

### 7.1.3 ContainerStructure Abstraction

- [ ] Design `ContainerStructure` enum for different structures
- [ ] Design `FieldMetadata` struct for document fields
- [ ] Design `BsonType` enum for MongoDB types
- [ ] Design `SchemaInference` struct for schema-less collections
- [ ] Design `DocumentTypeDefinition` for pattern-based typing
- [ ] Implement array statistics tracking

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/metadata.rs` - Add structure types (~200 lines)

**Code Design**:

```rust
/// Container structure for tables and collections
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ContainerStructure {
    Relational {
        columns: Vec<ColumnMetadata>,
        constraints: Vec<ConstraintMetadata>,
    },
    Document {
        fields: Vec<FieldMetadata>,
        sample_document: serde_json::Value,
        schema_inference: SchemaInference,
    },
}

/// Metadata for fields in document collections
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FieldMetadata {
    pub name: String,
    pub collection_name: String,
    pub data_types: Vec<BsonType>,
    pub presence_percentage: f64,
    pub is_indexed: bool,
    pub index_types: Vec<String>,
    pub is_array: bool,
    pub array_stats: Option<ArrayStats>,
    pub is_embedded_document: bool,
    pub nested_fields: Option<Vec<String>>,
    pub sample_values: Vec<serde_json::Value>,
    pub is_reference: bool,
    pub reference_target: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum BsonType {
    Double, String, Object, Array, BinData, ObjectId,
    Bool, Date, Null, Regex, JavaScript, Int32, Int64,
    Decimal128, Timestamp, MinKey, MaxKey,
}
```

---

### 7.1.4 DocumentRelationshipMetadata

- [ ] Design `DocumentRelationshipMetadata` struct
- [ ] Design `DocumentRelationshipType` enum
- [ ] Design `EmbeddedRelationship` struct
- [ ] Design `EmbeddedStructure` enum
- [ ] Implement relationship confidence scoring for documents

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/metadata.rs` - Add relationship types (~150 lines)

---

### 7.1.5 DatabaseProvider Trait Evolution

- [ ] Add `provider_category()` method to trait
- [ ] Rename `get_tables()` to `get_containers()` (deprecate old)
- [ ] Rename `get_columns()` to `get_container_structure()` (deprecate old)
- [ ] Add `get_constraints()` with default empty implementation
- [ ] Maintain backward compatibility with existing providers

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/provider.rs` - Evolve trait (~100 lines)

**Code Design**:

```rust
#[async_trait]
pub trait DatabaseProvider: Send + Sync {
    // New methods
    async fn get_containers(&self) -> DbResult<Vec<ContainerMetadata>>;
    async fn get_container_structure(&self, container: &str) -> DbResult<ContainerStructure>;

    // Provider metadata
    fn provider_category(&self) -> DatabaseCategory;

    // Backward compatibility - default implementations
    async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
        // Convert containers to tables for relational databases
    }
}
```

---

### 7.1.6 Unit Tests

- [ ] Test DatabaseCategory for each DatabaseType
- [ ] Test ContainerMetadata serialization/deserialization
- [ ] Test CollectionMetadata fields
- [ ] Test FieldMetadata with multiple BSON types
- [ ] Test SchemaInference structure
- [ ] Test DocumentRelationshipMetadata
- [ ] Test backward compatibility of trait changes

**Status**: ⏳ **PENDING**

**Tests Expected**: 8-10 tests

---

## Phase 7.2: MongoDB Configuration

### 7.2.1 MongoDBConfig Structure

- [ ] Design `MongoDBConfig` struct
- [ ] Design `MongoAuthMechanism` enum
- [ ] Implement connection string parsing
- [ ] Implement SRV record format support
- [ ] Implement replica set configuration
- [ ] Implement TLS/SSL configuration options
- [ ] Implement SSH tunnel integration

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/src/database/mongodb_config.rs` - MongoDB configuration (~300 lines)

**Files to Modify**:

- `src-tauri/src/database/config.rs` - Add MongoDB config to ConnectionConfig enum

**Code Design**:

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MongoDBConfig {
    pub uri: String,
    pub database: String,
    pub auth_database: Option<String>,
    pub username: Option<String>,
    #[serde(skip_serializing)]
    pub password: Option<String>,
    pub auth_mechanism: Option<MongoAuthMechanism>,
    pub use_tls: bool,
    pub tls_allow_invalid_certificates: bool,
    pub ssh_tunnel: Option<SshConfig>,
    pub connect_timeout_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MongoAuthMechanism {
    ScramSha1,
    ScramSha256,
    MongoDBX509,
    GSSAPI,
    Plain,
}
```

---

### 7.2.2 Connection String Parser

- [ ] Implement standard format parser
- [ ] Implement SRV format parser (`mongodb+srv://`)
- [ ] Implement replica set detection
- [ ] Implement auth mechanism detection
- [ ] Implement TLS option parsing
- [ ] Add connection string validation
- [ ] Add error handling for invalid formats

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/src/database/mongodb_connection_string.rs` - Parser (~400 lines)

**Connection String Formats**:

```rust
// Standard: mongodb://[username:password@]host1[:port1][,host2[:port2],...]/database[?options]
// SRV: mongodb+srv://cluster.example.com/database[?options]
```

---

### 7.2.3 Unit Tests

- [ ] Test standard connection string parsing
- [ ] Test SRV connection string parsing
- [ ] Test replica set parsing
- [ ] Test auth mechanism detection
- [ ] Test TLS option parsing
- [ ] Test password extraction
- [ ] Test invalid connection string handling

**Status**: ⏳ **PENDING**

**Tests Expected**: 7-10 tests

---

## Phase 7.3: MongoDB Dependencies and Setup

### 7.3.1 Cargo Dependencies

- [ ] Add `mongodb` crate (version 3.0+)
- [ ] Add `bson` crate (version 2.0+)
- [ ] Update `tokio` features if needed
- [ ] Verify compatibility with existing dependencies

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/Cargo.toml`

**Dependencies to Add**:

```toml
mongodb = "3.0"
bson = "2.0"
```

---

### 7.3.2 Module Structure

- [ ] Create `src-tauri/src/database/providers/mongodb.rs`
- [ ] Create `src-tauri/src/database/mongodb/mod.rs`
- [ ] Create `src-tauri/src/database/mongodb/schema_inference.rs`
- [ ] Create `src-tauri/src/database/mongodb/relationship_detector.rs`
- [ ] Create `src-tauri/src/database/mongodb/field_analyzer.rs`
- [ ] Update module exports

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/src/database/providers/mongodb.rs` - Main provider (~800 lines)
- `src-tauri/src/database/mongodb/mod.rs` - Module exports (~30 lines)
- `src-tauri/src/database/mongodb/schema_inference.rs` - Schema inference (~600 lines)
- `src-tauri/src/database/mongodb/relationship_detector.rs` - Relationships (~500 lines)
- `src-tauri/src/database/mongodb/field_analyzer.rs` - Field analysis (~400 lines)

**Files to Modify**:

- `src-tauri/src/database/mod.rs`
- `src-tauri/src/database/providers/mod.rs`

---

## Phase 7.4: MongoDB Provider Implementation

### 7.4.1 Provider Structure

- [ ] Design `MongoDBProvider` struct
- [ ] Implement `new()` constructor
- [ ] Add Client, Database, Config fields
- [ ] Add connection pool management
- [ ] Add read-only mode support

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

**Code Design**:

```rust
pub struct MongoDBProvider {
    client: Option<Client>,
    database: Option<mongodb::Database>,
    config: Option<MongoDBConfig>,
    read_only: bool,
}
```

---

### 7.4.2 Connection Implementation

- [ ] Implement `connect_resolved()` method
- [ ] Implement connection string parsing
- [ ] Implement credential configuration
- [ ] Implement TLS/SSL setup
- [ ] Implement connection timeout handling
- [ ] Implement connection testing
- [ ] Implement disconnection with cleanup

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

---

### 7.4.3 Collection Introspection

- [ ] Implement `get_containers()` method
- [ ] List all collections in database
- [ ] Detect collection types (regular, view, time-series, capped)
- [ ] Get collection statistics (count, size)
- [ ] Return ContainerMetadata::Collection results

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

---

### 7.4.4 Collection Structure Retrieval

- [ ] Implement `get_container_structure()` method
- [ ] Sample documents from collection
- [ ] Invoke FieldAnalyzer for field detection
- [ ] Invoke SchemaInference for schema analysis
- [ ] Return ContainerStructure::Document result

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

---

### 7.4.5 Index Metadata

- [ ] Implement `get_indexes()` method
- [ ] Query `system.indexes` collection
- [ ] Parse index specifications
- [ ] Detect index types (single, compound, unique, sparse, TTL, wildcard, text)
- [ ] Return IndexMetadata results

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

---

### 7.4.6 Constraints (Empty Implementation)

- [ ] Implement `get_constraints()` returning empty vec
- [ ] Document why MongoDB has no constraints
- [ ] Return appropriate error if called

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

---

### 7.4.7 Statistics

- [ ] Implement `get_container_stats()` method
- [ ] Get document count
- [ ] Get collection size in bytes
- [ ] Get average document size
- [ ] Get index size
- [ ] Return TableStats (renamed for collections)

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

---

### 7.4.8 Provider Metadata

- [ ] Implement `provider_type()` returning DatabaseType::MongoDB
- [ ] Implement `provider_category()` returning DatabaseCategory::Document
- [ ] Implement `version()` method
- [ ] Run buildInfo command to get MongoDB version

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

---

### 7.4.9 Data Query

- [ ] Implement `query_container()` method
- [ ] Query with pagination (limit/skip)
- [ ] Convert BSON to JSON for frontend
- [ ] Handle heterogeneous documents
- [ ] Return ContainerData result

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/mongodb.rs`

---

### 7.4.10 Unit Tests

- [ ] Test provider connection
- [ ] Test connection with different auth mechanisms
- [ ] Test connection with TLS
- [ ] Test collection listing
- [ ] Test collection metadata
- [ ] Test capped collection detection
- [ ] Test view detection
- [ ] Test index enumeration
- [ ] Test statistics retrieval
- [ ] Test data query with pagination

**Status**: ⏳ **PENDING**

**Tests Expected**: 10-12 tests

---

## Phase 7.5: Schema Inference Engine

### 7.5.1 Field Analyzer

- [ ] Design `FieldAnalyzer` struct
- [ ] Implement `new()` constructor
- [ ] Implement document sampling logic
- [ ] Implement field extraction from documents
- [ ] Implement BSON type detection
- [ ] Implement presence percentage calculation
- [ ] Implement array detection
- [ ] Implement embedded document detection
- [ ] Implement sample value collection

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/field_analyzer.rs`

**Code Design**:

```rust
pub struct FieldAnalyzer {
    sample_documents: Vec<Document>,
    sample_size: usize,
}

impl FieldAnalyzer {
    pub fn new(documents: Vec<Document>) -> Self { ... }

    pub fn analyze_fields(&self) -> DbResult<Vec<FieldMetadata>> {
        // Extract all unique fields
        // Determine types for each field
        // Calculate presence percentage
        // Detect array/embedded patterns
    }
}
```

---

### 7.5.2 Schema Inference

- [ ] Design `SchemaInferenceEngine` struct
- [ ] Implement `infer_schema()` method
- [ ] Implement field pattern detection
- [ ] Implement document type clustering
- [ ] Calculate confidence score
- [ ] Detect schema consistency
- [ ] Generate SchemaInference result

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/schema_inference.rs`

**Code Design**:

```rust
pub struct SchemaInferenceEngine {
    sample_size: usize,
    confidence_threshold: f64,
}

impl SchemaInferenceEngine {
    pub fn infer_schema(&self, documents: Vec<Document>) -> DbResult<SchemaInference> {
        // Analyze field patterns
        // Detect document types
        // Calculate consistency
        // Generate confidence score
    }

    pub fn detect_document_types(&self, documents: Vec<Document>) -> DbResult<Vec<DocumentTypeDefinition>> {
        // Group by field patterns
        // Identify common types
    }
}
```

---

### 7.5.3 Pattern Detection

- [ ] Implement email pattern detection
- [ ] Implement date pattern detection
- [ ] Implement ObjectId pattern detection
- [ ] Implement URL pattern detection
- [ ] Implement phone number pattern detection
- [ ] Implement geographic coordinate pattern detection

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/schema_inference.rs`

---

### 7.5.4 Nested Field Analysis

- [ ] Implement dot-notation field path generation
- [ ] Detect nested document patterns
- [ ] Detect nested array patterns
- [ ] Calculate nesting depth
- [ ] Identify common nested structures

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/field_analyzer.rs`

---

### 7.5.5 Unit Tests

- [ ] Test field analysis with homogeneous documents
- [ ] Test field analysis with heterogeneous documents
- [ ] Test type detection (all BSON types)
- [ ] Test presence percentage calculation
- [ ] Test array detection
- [ ] Test embedded document detection
- [ ] Test schema inference with consistent schema
- [ ] Test schema inference with inconsistent schema
- [ ] Test document type detection
- [ ] Test pattern detection (email, date, ObjectId)
- [ ] Test nested field analysis

**Status**: ⏳ **PENDING**

**Tests Expected**: 11-15 tests

---

## Phase 7.6: Relationship Detection

### 7.6.1 Relationship Detector

- [ ] Design `DocumentRelationshipDetector` struct
- [ ] Implement `new()` constructor
- [ ] Implement `detect_relationships()` main method
- [ ] Implement collection iteration
- [ ] Aggregate all relationship types

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/relationship_detector.rs`

**Code Design**:

```rust
pub struct DocumentRelationshipDetector {
    db: mongodb::Database,
}

impl DocumentRelationshipDetector {
    pub async fn detect_relationships(&self) -> DbResult<Vec<DocumentRelationshipMetadata>> {
        let mut relationships = Vec::new();

        relationships.extend(self.detect_manual_references().await?);
        relationships.extend(self.detect_dbref_patterns().await?);
        relationships.extend(self.detect_embedded_relationships().await?);
        relationships.extend(self.detect_array_references().await?);

        Ok(relationships)
    }
}
```

---

### 7.6.2 Manual Reference Detection

- [ ] Implement `detect_manual_references()` method
- [ ] Find fields ending with "\_id"
- [ ] Verify values are ObjectId type
- [ ] Match field name to collection names
- [ ] Create DocumentRelationshipMetadata results
- [ ] Calculate confidence based on naming match

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/relationship_detector.rs`

**Detection Logic**:

```rust
// Example: "userId" field → "users" collection
// Example: "orderId" field → "orders" collection
```

---

### 7.6.3 DBRef Pattern Detection

- [ ] Implement `detect_dbref_patterns()` method
- [ ] Detect DBRef structure: `{ "$ref": "...", "$id": ... }`
- [ ] Extract reference target collection
- [ ] Extract reference ID
- [ ] Create DocumentRelationshipMetadata results

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/relationship_detector.rs`

**DBRef Structure**:

```json
{ "$ref": "users", "$id": ObjectId("..."), "$db": "mydb" }
```

---

### 7.6.4 Embedded Relationship Detection

- [ ] Implement `detect_embedded_relationships()` method
- [ ] Find fields containing sub-documents
- [ ] Detect single embedded documents
- [ ] Detect arrays of embedded documents
- [ ] Create EmbeddedRelationship metadata
- [ ] Determine cardinality (one-to-one, one-to-many)

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/relationship_detector.rs`

---

### 7.6.5 Array Reference Detection

- [ ] Implement `detect_array_references()` method
- [ ] Find arrays of ObjectIds
- [ ] Determine likely target collection
- [ ] Create many-to-many relationship metadata
- [ ] Calculate confidence based on field names

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/relationship_detector.rs`

---

### 7.6.6 Relationship Validation

- [ ] Implement reference existence checking
- [ ] Verify referenced collections exist
- [ ] Sample referenced documents to validate
- [ ] Update confidence based on validation results

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/mongodb/relationship_detector.rs`

---

### 7.6.7 Unit Tests

- [ ] Test manual reference detection
- [ ] Test DBRef pattern detection
- [ ] Test embedded single document detection
- [ ] Test embedded array detection
- [ ] Test array reference detection
- [ ] Test relationship validation
- [ ] Test confidence scoring
- [ ] Test cardinality detection

**Status**: ⏳ **PENDING**

**Tests Expected**: 8-10 tests

---

## Phase 7.7: MongoDB Commands

### 7.7.1 Connection String Parser Command

- [ ] Implement `parse_mongodb_connection_string_command`
- [ ] Add connection string validation
- [ ] Return parsed connection info
- [ ] Add error handling for invalid formats

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/src/commands/mongodb.rs` - MongoDB-specific commands (~200 lines)

**Command Signature**:

```rust
#[tauri::command]
pub async fn parse_mongodb_connection_string_command(
    connection_string: String,
) -> Result<MongoDBConnectionInfo, String>
```

---

### 7.7.2 Workspace Creation Command

- [ ] Implement `create_mongodb_workspace_command`
- [ ] Parse connection string
- [ ] Validate MongoDB configuration
- [ ] Create workspace with MongoDB config
- [ ] Store SSH tunnel configuration if present
- [ ] Store credentials in keyring
- [ ] Handle connection errors

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/commands/mongodb.rs`

**Command Signature**:

```rust
#[tauri::command]
pub async fn create_mongodb_workspace_command(
    name: String,
    connection_string: String,
    database: String,
    username: Option<String>,
    password: Option<String>,
    ssh_tunnel: Option<SshConfig>,
    state: State<'_, ConnectionManager>,
) -> Result<WorkspaceResponse, String>
```

---

### 7.7.3 Collection Details Command

- [ ] Implement `get_collection_details_command`
- [ ] Return CollectionMetadata
- [ ] Include field metadata
- [ ] Include schema inference
- [ ] Include sample document

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/commands/mongodb.rs`

**Command Signature**:

```rust
#[tauri::command]
pub async fn get_collection_details_command(
    workspace_id: String,
    collection_name: String,
    state: State<'_, ConnectionManager>,
) -> Result<CollectionDetails, String>
```

---

### 7.7.4 Command Registration

- [ ] Register `parse_mongodb_connection_string_command`
- [ ] Register `create_mongodb_workspace_command`
- [ ] Register `get_collection_details_command`
- [ ] Add to invoke_handler in lib.rs

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/lib.rs`
- `src-tauri/src/commands/mod.rs`

---

## Phase 7.8: AI Prompts for MongoDB

### 7.8.1 Collection Explanation Prompt

- [ ] Design `CollectionExplanationPrompt` struct
- [ ] Implement PromptTemplate trait
- [ ] Format collection metadata for AI
- [ ] Format field metadata with types and presence
- [ ] Format schema inference results
- [ ] Format document types detected
- [ ] Format relationships

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/src/ai/prompts/collection_prompts.rs` - Collection prompts (~400 lines)

**Code Design**:

```rust
pub struct CollectionExplanationPrompt {
    collection: CollectionMetadata,
    fields: Vec<FieldMetadata>,
    schema_inference: SchemaInference,
    relationships: Vec<DocumentRelationshipMetadata>,
}

impl PromptTemplate for CollectionExplanationPrompt {
    fn render(&self) -> String {
        // Format for AI consumption
    }
}
```

---

### 7.8.2 Field Explanation Prompt

- [ ] Design `FieldExplanationPrompt` struct
- [ ] Implement PromptTemplate trait
- [ ] Format field metadata
- [ ] Include sample values
- [ ] Include type information
- [ ] Include reference information if applicable

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/ai/prompts/collection_prompts.rs`

---

### 7.8.3 Document Relationship Prompt

- [ ] Design `DocumentRelationshipPrompt` struct
- [ ] Implement PromptTemplate trait
- [ ] Format relationship type
- [ ] Format reference field path
- [ ] Format embedded structure if applicable
- [ ] Include cardinality information

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/ai/prompts/collection_prompts.rs`

---

### 7.8.4 Onboarding Prompt Adaptation

- [ ] Update `DatabaseOnboardingPrompt` for collections
- [ ] Handle schema-less nature
- [ ] Focus on document types rather than fixed schema
- [ ] Emphasize reference patterns
- [ ] Include embedded structures

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/ai/prompts/onboarding_prompts.rs`

---

### 7.8.5 Unit Tests

- [ ] Test collection explanation prompt rendering
- [ ] Test field explanation prompt rendering
- [ ] Test relationship prompt rendering
- [ ] Test onboarding prompt for MongoDB
- [ ] Test prompt output validity

**Status**: ⏳ **PENDING**

**Tests Expected**: 5-7 tests

---

## Phase 7.9: Frontend TypeScript Types

### 7.9.1 Database Types

- [ ] Define `DatabaseCategory` type
- [ ] Define `DatabaseType` with MongoDB variant
- [ ] Define `ContainerMetadata` union type
- [ ] Define `CollectionMetadata` interface
- [ ] Define `CollectionType` enum
- [ ] Define `FieldMetadata` interface
- [ ] Define `BsonType` enum
- [ ] Define `SchemaInference` interface

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/types/workspace.ts`
- `src/types/schema.ts`

**Code Design**:

```typescript
export type DatabaseCategory =
  | "relational"
  | "document"
  | "keyvalue"
  | "search"
  | "graph"
  | "timeseries";

export type ContainerMetadata = TableMetadata | CollectionMetadata;

export interface CollectionMetadata {
  name: string;
  database: string;
  collectionType: CollectionType;
  estimatedDocumentCount?: number;
  sizeBytes?: number;
  avgDocumentSize?: number;
  isCapped: boolean;
  cappedMaxSize?: number;
  validationRules?: ValidationRule[];
  comment?: string;
}

export interface FieldMetadata {
  name: string;
  collectionName: string;
  dataTypes: BsonType[];
  presencePercentage: number;
  isIndexed: boolean;
  indexTypes: string[];
  isArray: boolean;
  arrayStats?: ArrayStats;
  isEmbeddedDocument: boolean;
  nestedFields?: string[];
  sampleValues: unknown[];
  isReference: boolean;
  referenceTarget?: string;
}
```

---

### 7.9.2 MongoDB Configuration Types

- [ ] Define `MongoDBConfig` interface
- [ ] Define `MongoAuthMechanism` type
- [ ] Update `ConnectionConfig` union type
- [ ] Define `MongoDBConnectionInfo` interface

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/types/workspace.ts`

---

### 7.9.3 Relationship Types

- [ ] Define `DocumentRelationshipMetadata` interface
- [ ] Define `DocumentRelationshipType` enum
- [ ] Define `EmbeddedRelationship` interface
- [ ] Define `EmbeddedStructure` enum

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/types/schema.ts`

---

## Phase 7.10: Frontend MongoDB UI

### 7.10.1 Connection Type Selector

- [ ] Add "Document" category to database type selector
- [ ] Add MongoDB to database options
- [ ] Update category labels
- [ ] Handle MongoDB selection

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/components/ConnectionDialogSimple.tsx`
- `src/components/ConnectionDialog.tsx`

---

### 7.10.2 MongoDB Connection Config Component

- [ ] Create `MongoDBConnectionConfig.tsx`
- [ ] Add connection string input field
- [ ] Add database name input
- [ ] Add username/password fields
- [ ] Add auth mechanism selector
- [ ] Add TLS toggle
- [ ] Add "Parse Connection String" button
- [ ] Display parsed connection info
- [ ] Integrate SSH tunnel configuration
- [ ] Add "Test Connection" button

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src/components/MongoDBConnectionConfig.tsx` (~400 lines)

---

### 7.10.3 Schema Tree Adaptation

- [ ] Update SchemaTreeNode for collections
- [ ] Display "Collections" instead of "Tables" for MongoDB
- [ ] Add document type nodes
- [ ] Add field nodes with type indicators
- [ ] Show presence percentage for fields
- [ ] Handle nested field display

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/components/SchemaTree.tsx`

---

### 7.10.4 Collection Detail Panel

- [ ] Create `CollectionDetailPanel.tsx`
- [ ] Display collection metadata (count, size, capped)
- [ ] Display schema inference results
- [ ] Display document types detected
- [ ] Display field list with types
- [ ] Display presence percentages
- [ ] Display indexes
- [ ] Display relationships (references, embedded)

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src/components/CollectionDetailPanel.tsx` (~500 lines)

---

### 7.10.5 Field Metadata Display

- [ ] Create `FieldMetadataList.tsx`
- [ ] Display field name with dot notation
- [ ] Display all detected types
- [ ] Display presence percentage bar
- [ ] Display index indicators
- [ ] Display array/embedded indicators
- [ ] Display reference target if applicable
- [ ] Show sample values

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src/components/FieldMetadataList.tsx` (~300 lines)

---

### 7.10.6 Document Types Display

- [ ] Create `DocumentTypesList.tsx`
- [ ] Display detected document types
- [ ] Show percentage of each type
- [ ] Show fields for each type
- [ ] Show example document for each type

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src/components/DocumentTypesList.tsx` (~200 lines)

---

### 7.10.7 Schema Inference Display

- [ ] Create `SchemaInferencePanel.tsx`
- [ ] Display schema consistency indicator
- [ ] Display confidence score
- [ ] Display documents analyzed count
- [ ] Display common patterns detected

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src/components/SchemaInferencePanel.tsx` (~200 lines)

---

### 7.10.8 Relationship Display for Documents

- [ ] Update `RelationshipGraph` for document relationships
- [ ] Display manual references
- [ ] Display DBRef relationships
- [ ] Display embedded relationships
- [ ] Use different edge styles for different types
- [ ] Add legend for relationship types

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/components/RelationshipGraph.tsx`

---

## Phase 7.11: Workspace Store Updates

### 7.11.1 Store Type Updates

- [ ] Add MongoDB to `CreateWorkspaceParams` union
- [ ] Add `MongoDBConnectionInfo` type
- [ ] Update store state for document databases
- [ ] Add collection-specific state

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/stores/workspace-store.ts`

---

### 7.11.2 Connection String Parsing

- [ ] Implement `parseMongoDBConnectionString` method
- [ ] Call backend parser command
- [ ] Handle parsing errors
- [ ] Return typed connection info

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/stores/workspace-store.ts`

**Method Signature**:

```typescript
parseMongoDBConnectionString: (connStr: string) =>
  Promise<MongoDBConnectionInfo>;
```

---

### 7.11.3 Workspace Creation

- [ ] Implement `createMongoDBWorkspace` method
- [ ] Handle connection string parameter
- [ ] Handle database name parameter
- [ ] Handle credentials
- [ ] Handle SSH tunnel configuration
- [ ] Update workspace list on success

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/stores/workspace-store.ts`

---

## Phase 7.12: Schema Store Updates

### 7.12.1 Schema State for Collections

- [ ] Add collections to schema state
- [ ] Add field metadata
- [ ] Add schema inference results
- [ ] Add document types
- [ ] Update selectors for collections

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/stores/schema-store.ts`

---

### 7.12.2 Collection Metadata Retrieval

- [ ] Implement `getCollectionDetails` method
- [ ] Call backend collection details command
- [ ] Cache collection metadata
- [ ] Handle schema-less nature

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/stores/schema-store.ts`

---

## Phase 7.13: Testing Infrastructure

### 7.13.1 Docker Test Environment

- [ ] Create `docker-compose-mongodb.yml`
- [ ] Add MongoDB 7 service
- [ ] Add test data initialization script
- [ ] Add SSH bastion for tunnel testing
- [ ] Create sample collections with different schemas
- [ ] Create test data for relationship detection

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/tests/docker-compose-mongodb.yml` (~80 lines)
- `src-tauri/tests/fixtures/mongo-init.js` - Test data (~200 lines)

**Test Collections**:

- Users (consistent schema)
- Orders (references to users)
- Products (embedded categories)
- Logs (capped collection)
- Events (time-series)
- MixedSchema (heterogeneous documents)

---

### 7.13.2 Integration Tests

- [ ] Test MongoDB connection
- [ ] Test connection with auth
- [ ] Test connection with TLS
- [ ] Test SSH tunnel to MongoDB
- [ ] Test collection listing
- [ ] Test collection metadata
- [ ] Test field analysis
- [ ] Test schema inference
- [ ] Test relationship detection
- [ ] Test reference detection
- [ ] Test embedded detection
- [ ] Test statistics retrieval

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/tests/integration_mongodb.rs` (~400 lines)

**Tests Expected**: 12-15 tests

---

### 7.13.3 Unit Tests Summary

- **Architecture** (Phase 7.1): 8-10 tests
- **Configuration** (Phase 7.2): 7-10 tests
- **Provider** (Phase 7.4): 10-12 tests
- **Schema Inference** (Phase 7.5): 11-15 tests
- **Relationships** (Phase 7.6): 8-10 tests
- **Commands** (Phase 7.7): 4-6 tests
- **AI Prompts** (Phase 7.8): 5-7 tests

**Total Unit Tests Expected**: 53-70 tests

---

### 7.13.4 Manual Testing Plan

- [ ] Connect to local MongoDB
- [ ] Connect to MongoDB Atlas (cloud)
- [ ] Connect with different auth mechanisms
- [ ] Test connection string parsing (standard format)
- [ ] Test connection string parsing (SRV format)
- [ ] Test with SSH tunnel
- [ ] Verify collection listing
- [ ] Verify capped collection detection
- [ ] Verify view detection
- [ ] Verify time-series collection detection
- [ ] Test field analysis on homogeneous collection
- [ ] Test field analysis on heterogeneous collection
- [ ] Verify schema inference
- [ ] Verify document type detection
- [ ] Verify manual reference detection
- [ ] Verify DBRef detection
- [ ] Verify embedded relationship detection
- [ ] Test AI explanation for collections
- [ ] Test AI explanation for fields
- [ ] Verify UI displays collections correctly
- [ ] Verify relationship graph for documents

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/tests/MANUAL_TESTING_MONGODB.md`

---

## Phase 7.14: Documentation

### 7.14.1 User Documentation

- [ ] Write MongoDB connection guide
- [ ] Document connection string formats
- [ ] Document SSH tunnel setup for MongoDB
- [ ] Add screenshots of MongoDB UI
- [ ] Document schema inference behavior
- [ ] Document relationship detection patterns
- [ ] Add troubleshooting section
- [ ] Add security best practices

**Status**: ⏳ **PENDING**

**Files to Create**:

- `docs/database/MONGODB_CONNECTION_GUIDE.md` (~500 lines)

---

### 7.14.2 Developer Documentation

- [ ] Document DatabaseCategory abstraction
- [ ] Document ContainerMetadata architecture
- [ ] Document CollectionMetadata structure
- [ ] Document FieldMetadata structure
- [ ] Document SchemaInferenceEngine
- [ ] Document DocumentRelationshipDetector
- [ ] Document MongoDB provider architecture
- [ ] Add code examples

**Status**: ⏳ **PENDING**

**Files to Create**:

- `docs/phases/PHASE_7.1_DATABASE_CATEGORY.md` (~200 lines)
- `docs/phases/PHASE_7.4_MONGODB_PROVIDER.md` (~300 lines)
- `docs/phases/PHASE_7.5_SCHEMA_INFERENCE.md` (~250 lines)
- `docs/phases/PHASE_7.6_RELATIONSHIPS.md` (~200 lines)

---

### 7.14.3 Update Existing Documentation

- [ ] Update README.md with MongoDB support
- [ ] Update docs/index.md with MongoDB plan link
- [ ] Update architecture diagrams
- [ ] Update tech stack list
- [ ] Add MongoDB to feature list

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `README.md`
- `docs/index.md`
- `docs/database/MONGODB_DOCUMENT_DATABASES.md` - Link to tasks

---

## Summary

### Files to Create (19)

1. `src-tauri/src/database/mongodb_config.rs` (~300 lines)
2. `src-tauri/src/database/mongodb_connection_string.rs` (~400 lines)
3. `src-tauri/src/database/mongodb/mod.rs` (~30 lines)
4. `src-tauri/src/database/providers/mongodb.rs` (~800 lines)
5. `src-tauri/src/database/mongodb/schema_inference.rs` (~600 lines)
6. `src-tauri/src/database/mongodb/relationship_detector.rs` (~500 lines)
7. `src-tauri/src/database/mongodb/field_analyzer.rs` (~400 lines)
8. `src-tauri/src/commands/mongodb.rs` (~200 lines)
9. `src-tauri/src/ai/prompts/collection_prompts.rs` (~400 lines)
10. `src/components/MongoDBConnectionConfig.tsx` (~400 lines)
11. `src/components/CollectionDetailPanel.tsx` (~500 lines)
12. `src/components/FieldMetadataList.tsx` (~300 lines)
13. `src/components/DocumentTypesList.tsx` (~200 lines)
14. `src/components/SchemaInferencePanel.tsx` (~200 lines)
15. `src-tauri/tests/integration_mongodb.rs` (~400 lines)
16. `src-tauri/tests/docker-compose-mongodb.yml` (~80 lines)
17. `src-tauri/tests/fixtures/mongo-init.js` (~200 lines)
18. `docs/database/MONGODB_CONNECTION_GUIDE.md` (~500 lines)
19. Multiple phase documentation files (~1000 lines total)

### Files to Modify (20+)

1. `src-tauri/Cargo.toml` - Add dependencies
2. `src-tauri/src/database/metadata.rs` - Add document types
3. `src-tauri/src/database/provider.rs` - Evolve trait
4. `src-tauri/src/database/config.rs` - Add MongoDB config
5. `src-tauri/src/database/mod.rs` - Module exports
6. `src-tauri/src/database/providers/mod.rs` - Module exports
7. `src-tauri/src/lib.rs` - Register commands
8. `src-tauri/src/commands/mod.rs` - Module exports
9. `src-tauri/src/ai/prompts/onboarding_prompts.rs` - Adapt for MongoDB
10. `src/types/workspace.ts` - MongoDB types
11. `src/types/schema.ts` - Document types
12. `src/stores/workspace-store.ts` - MongoDB methods
13. `src/stores/schema-store.ts` - Collection support
14. `src/components/ConnectionDialogSimple.tsx` - Add MongoDB
15. `src/components/ConnectionDialog.tsx` - Add MongoDB
16. `src/components/SchemaTree.tsx` - Collection support
17. `src/components/RelationshipGraph.tsx` - Document relationships
18. `README.md` - Update documentation
19. `docs/index.md` - Add MongoDB plan
20. `docs/database/MONGODB_DOCUMENT_DATABASES.md` - Add link

### Dependencies to Add

```toml
# src-tauri/Cargo.toml
mongodb = "3.0"
bson = "2.0"
```

### Estimated Effort by Phase

| Phase                      | Tasks         | Hours             | Complexity | Risk   |
| -------------------------- | ------------- | ----------------- | ---------- | ------ |
| 7.1 - Category Abstraction | 6             | 12-16             | High       | High   |
| 7.2 - Configuration        | 3             | 6-8               | Medium     | Low    |
| 7.3 - Dependencies         | 2             | 2-3               | Low        | None   |
| 7.4 - Provider             | 10            | 30-40             | Very High  | High   |
| 7.5 - Schema Inference     | 5             | 24-32             | Very High  | Medium |
| 7.6 - Relationships        | 7             | 18-24             | High       | Medium |
| 7.7 - Commands             | 4             | 8-12              | Medium     | Low    |
| 7.8 - AI Prompts           | 5             | 12-16             | Medium     | Low    |
| 7.9 - Frontend Types       | 3             | 4-6               | Low        | None   |
| 7.10 - Frontend UI         | 8             | 24-32             | Medium     | Low    |
| 7.11 - Workspace Store     | 3             | 6-8               | Medium     | Low    |
| 7.12 - Schema Store        | 2             | 4-6               | Medium     | Low    |
| 7.13 - Testing             | 4             | 16-20             | Medium     | Low    |
| 7.14 - Documentation       | 3             | 12-16             | Low        | None   |
| **Total**                  | **65+ tasks** | **178-239 hours** |            |        |

### Timeline (Parallel Work)

With **2 developers** working in parallel:

| Phase     | Duration        | Dependencies             |
| --------- | --------------- | ------------------------ |
| 7.1       | 1.5-2 weeks     | None                     |
| 7.2       | 3-4 days        | None (parallel with 7.1) |
| 7.3       | 1 day           | None (parallel with 7.1) |
| 7.4       | 3-4 weeks       | 7.1, 7.2, 7.3            |
| 7.5       | 2-3 weeks       | 7.4 (partial)            |
| 7.6       | 1.5-2 weeks     | 7.4, 7.5                 |
| 7.7       | 1 week          | 7.4                      |
| 7.8       | 1 week          | 7.5                      |
| 7.9       | 2-3 days        | 7.1 (parallel with 7.4+) |
| 7.10      | 2-3 weeks       | 7.9                      |
| 7.11      | 3-4 days        | 7.7, 7.9                 |
| 7.12      | 2-3 days        | 7.7, 7.9                 |
| 7.13      | 1.5-2 weeks     | All phases               |
| 7.14      | 1 week          | All phases               |
| **Total** | **12-16 weeks** |                          |

**With 1 developer:** 24-32 weeks

### Success Criteria

- [ ] Users can connect to MongoDB databases
- [ ] Connection string parser handles all MongoDB formats
- [ ] SSH tunneling works with MongoDB
- [ ] Collections display correctly in UI
- [ ] Schema inference works on heterogeneous data
- [ ] Field analysis detects all BSON types
- [ ] Relationship detection finds references
- [ ] Relationship detection finds embedded docs
- [ ] AI explains collections accurately
- [ ] AI explains fields with multiple types
- [ ] UI displays document types
- [ ] UI shows presence percentages
- [ ] Comprehensive test coverage (50+ tests)
- [ ] User documentation complete
- [ ] Architecture supports future NoSQL databases

### Future NoSQL Databases (After MongoDB)

After MongoDB implementation, the architecture will support:

| Database           | Type       | Effort      | Notes                           |
| ------------------ | ---------- | ----------- | ------------------------------- |
| CouchDB            | Document   | 60-80 hrs   | HTTP-based, reuse patterns      |
| Amazon DocumentDB  | Document   | 20-30 hrs   | MongoDB-compatible              |
| Firebase Firestore | Document   | 80-100 hrs  | Separate implementation         |
| Elasticsearch      | Search     | 100-120 hrs | Search-focused, different model |
| Redis              | Key-value  | 50-70 hrs   | Simple key-value model          |
| Neo4j              | Graph      | 120-150 hrs | Graph database model            |
| InfluxDB           | TimeSeries | 80-100 hrs  | Time-series optimization        |

### Current Progress

**Overall Progress**: 0% (Not started)

**Phase Progress**:

- Phase 7.1: 0% (0/6 tasks)
- Phase 7.2: 0% (0/3 tasks)
- Phase 7.3: 0% (0/2 tasks)
- Phase 7.4: 0% (0/10 tasks)
- Phase 7.5: 0% (0/5 tasks)
- Phase 7.6: 0% (0/7 tasks)
- Phase 7.7: 0% (0/4 tasks)
- Phase 7.8: 0% (0/5 tasks)
- Phase 7.9: 0% (0/3 tasks)
- Phase 7.10: 0% (0/8 tasks)
- Phase 7.11: 0% (0/3 tasks)
- Phase 7.12: 0% (0/2 tasks)
- Phase 7.13: 0% (0/4 tasks)
- Phase 7.14: 0% (0/3 tasks)

**Total Tasks**: 65+ tasks
**Completed**: 0
**In Progress**: 0
**Pending**: 65+
