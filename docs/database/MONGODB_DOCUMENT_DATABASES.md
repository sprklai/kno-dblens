# MongoDB and Document Database Integration

This document covers the architectural changes, challenges, and implementation strategy for incorporating MongoDB and other document-based databases into Kno.

**Table of Contents**

- [Overview](#overview)
- [Architectural Challenges](#architectural-challenges)
- [Current vs. Document Database Paradigms](#current-vs-document-database-paradigms)
- [Required Architecture Changes](#required-architecture-changes)
- [Implementation Strategy](#implementation-strategy)
- [Effort Estimation](#effort-estimation)
- [Phased Implementation Plan](#phased-implementation-plan)
- [MongoDB-Specific Considerations](#mongodb-specific-considerations)
- [Other Document Databases](#other-document-databases)

---

## Overview

### Current State

Kno currently supports **relational databases only**:

| Database   | Type       | Status      | Architecture Fit    |
| ---------- | ---------- | ----------- | ------------------- |
| SQLite     | Relational | ✅ Complete | Perfect (SQL-based) |
| PostgreSQL | Relational | ✅ Complete | Perfect (SQL-based) |
| MySQL      | Relational | ✅ Complete | Perfect (SQL-based) |

### Target State

Add **document-based database** support:

| Database           | Type            | Priority | Complexity |
| ------------------ | --------------- | -------- | ---------- |
| MongoDB            | Document        | High     | Very High  |
| CouchDB            | Document        | Medium   | High       |
| Firebase Firestore | Document        | Low      | Very High  |
| Amazon DocumentDB  | Document        | Medium   | High       |
| Elasticsearch      | Search/Document | Medium   | High       |

---

## Architectural Challenges

### Fundamental Paradigm Mismatch

```
┌─────────────────────────────────────────────────────────────────┐
│                  RELATIONAL (Current)                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Database → Schema → Tables → Columns → Rows                    │
│                                                                 │
│  Key Concepts:                                                  │
│  ├─ Tables with fixed schema                                    │
│  ├─ Columns with data types                                     │
│  ├─ Foreign key relationships                                   │
│  ├─ Constraints (PK, FK, Unique, Check)                         │
│  ├─ SQL-based queries                                           │
│  └─ Join operations                                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                  DOCUMENT (MongoDB)                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Database → Collections → Documents → Fields                    │
│                                                                 │
│  Key Concepts:                                                  │
│  ├─ Collections with flexible schema                            │
│  ├─ Documents with varying fields                               │
│  ├─ Embedded documents and arrays                               │
│  ├─ References (DBRef)                                          │
│  ├─ Aggregation pipeline                                        │
│  └─ Index-based queries                                         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Challenge Analysis

| Challenge                    | Impact                                    | Complexity |
| ---------------------------- | ----------------------------------------- | ---------- |
| **Schema-less design**       | Cannot rely on fixed column definitions   | High       |
| **No foreign keys**          | Relationship inference becomes critical   | Very High  |
| **Embedded documents**       | Nested structure complicates metadata     | High       |
| **Array fields**             | Array elements as "virtual" relationships | Medium     |
| **Flexible types**           | Field types vary per document             | Medium     |
| **No joins**                 | Aggregation pipeline instead of SQL joins | High       |
| **Different query language** | MQL instead of SQL                        | Medium     |
| **Collection vs. table**     | Conceptual mapping needed                 | Low        |

---

## Current vs. Document Database Paradigms

### Terminology Mapping

| Relational  | Document (MongoDB)       | Notes                       |
| ----------- | ------------------------ | --------------------------- |
| Database    | Database                 | Same concept                |
| Schema      | Database                 | Collections within database |
| Table       | Collection               | Container for data          |
| Row         | Document                 | Individual data record      |
| Column      | Field                    | Document property           |
| Primary Key | `_id` field              | Unique identifier           |
| Foreign Key | DBRef / Manual reference | Not enforced by database    |
| Index       | Index                    | Similar concept             |
| View        | View (MongoDB 4.0+)      | Materialized views          |
| Join        | `$lookup` (aggregation)  | Not same as SQL join        |

### Metadata Structure Differences

**Current (Relational):**

```rust
pub struct TableMetadata {
    pub name: String,
    pub schema: Option<String>,
    pub table_type: TableType,        // Table, View, MaterializedView
    pub comment: Option<String>,
    pub row_count: Option<i64>,
}

pub struct ColumnMetadata {
    pub name: String,
    pub table_name: String,
    pub data_type: String,            // Fixed type
    pub is_nullable: bool,            // Always defined
    pub is_primary_key: bool,
    pub default_value: Option<String>,
    pub ordinal_position: i32,        // Fixed position
}
```

**Required (Document):**

```rust
pub struct CollectionMetadata {
    pub name: String,
    pub database: String,
    pub collection_type: CollectionType, // Collection, View
    pub comment: Option<String>,
    pub estimated_document_count: Option<i64>,
    pub is_capped: bool,               // MongoDB-specific
    pub size_bytes: Option<i64>,
}

pub struct FieldMetadata {
    pub name: String,
    pub collection_name: String,
    pub data_types: Vec<String>,       // Multiple types possible!
    pub presence_percentage: f64,      // % of documents with this field
    pub is_indexed: bool,
    pub is_array: bool,                // Field is often an array
    pub is_embedded_document: bool,    // Field contains sub-documents
    pub sample_values: Vec<serde_json::Value>, // Example values
}
```

---

## Required Architecture Changes

### 1. DatabaseProvider Trait Evolution

**Current trait is too relational-specific:**

```rust
#[async_trait]
pub trait DatabaseProvider: Send + Sync {
    // Connection Lifecycle - ✅ Works for all
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()>;
    async fn disconnect(&mut self) -> DbResult<()>;
    async fn test_connection(&self) -> DbResult<bool>;
    async fn is_read_only(&self) -> DbResult<bool>;

    // Schema Introspection - ❌ Too relational!
    async fn get_tables(&self) -> DbResult<Vec<TableMetadata>>;
    async fn get_columns(&self, table: &str) -> DbResult<Vec<ColumnMetadata>>;
    async fn get_constraints(&self, table: &str) -> DbResult<Vec<ConstraintMetadata>>;

    // Statistics - ✅ Can be adapted
    async fn get_table_stats(&self, table: &str) -> DbResult<TableStats>;
    async fn get_column_stats(&self, table: &str, column: &str) -> DbResult<ColumnStats>;

    // Relationships - ❌ Relational-specific!
    async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>>;
}
```

**Proposed generic trait:**

```rust
#[async_trait]
pub trait DatabaseProvider: Send + Sync {
    // Connection Lifecycle
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()>;
    async fn disconnect(&mut self) -> DbResult<()>;
    async fn test_connection(&self) -> DbResult<bool>;
    async fn is_read_only(&self) -> DbResult<bool>;

    // Generic Schema Introspection
    async fn get_containers(&self) -> DbResult<Vec<ContainerMetadata>>;
    async fn get_container_structure(&self, container: &str) -> DbResult<ContainerStructure>;
    async fn get_constraints(&self, container: &str) -> DbResult<Vec<ConstraintMetadata>>;
    async fn get_indexes(&self, container: &str) -> DbResult<Vec<IndexMetadata>>;
    async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>>;

    // Statistics
    async fn get_container_stats(&self, container: &str) -> DbResult<ContainerStats>;
    async fn get_field_stats(&self, container: &str, field: &str) -> DbResult<FieldStats>;

    // Provider Metadata
    fn provider_type(&self) -> DatabaseType;
    fn provider_category(&self) -> DatabaseCategory;  // NEW: Relational vs Document
    async fn version(&self) -> DbResult<String>;

    // Data Query
    async fn query_container(
        &self,
        container: &str,
        limit: usize,
        offset: usize,
    ) -> DbResult<ContainerData>;
}

// New enums
pub enum DatabaseCategory {
    Relational,    // SQLite, PostgreSQL, MySQL
    Document,      // MongoDB, CouchDB
    Keyalue,       // Redis (future)
    Search,        // Elasticsearch (future)
    Graph,         // Neo4j (future)
    TimeSeries,    // InfluxDB (future)
}

pub enum ContainerMetadata {
    Table(TableMetadata),
    Collection(CollectionMetadata),
}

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
```

### 2. New Metadata Structures

```rust
/// Metadata for document-based collections
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollectionMetadata {
    /// Collection name
    pub name: String,
    /// Database name
    pub database: String,
    /// Collection type
    pub collection_type: CollectionType,
    /// Estimated document count
    pub estimated_document_count: Option<i64>,
    /// Collection size in bytes
    pub size_bytes: Option<i64>,
    /// Average document size
    pub avg_document_size: Option<i64>,
    /// Whether this is a capped collection
    pub is_capped: bool,
    /// Capped collection max size
    pub capped_max_size: Option<i64>,
    /// Collection validation rules
    pub validation_rules: Option<Vec<ValidationRule>>,
    /// Comment/description
    pub comment: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CollectionType {
    Collection,
    View,
    TimeSeries,  // MongoDB 5.0+
}

/// Metadata for fields in document collections
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FieldMetadata {
    /// Field name (supports dot notation for nested: "address.city")
    pub name: String,
    /// Collection name
    pub collection_name: String,
    /// All data types found for this field
    pub data_types: Vec<BsonType>,
    /// Percentage of documents containing this field
    pub presence_percentage: f64,
    /// Whether field is indexed
    pub is_indexed: bool,
    /// Index types on this field
    pub index_types: Vec<String>,
    /// Whether field typically contains arrays
    pub is_array: bool,
    /// Array length statistics (if applicable)
    pub array_stats: Option<ArrayStats>,
    /// Whether field contains embedded documents
    pub is_embedded_document: bool,
    /// Nested fields within embedded document
    pub nested_fields: Option<Vec<String>>,
    /// Sample values for type inference
    pub sample_values: Vec<serde_json::Value>,
    /// Field appears to be a reference (DBRef-like pattern)
    pub is_reference: bool,
    /// If reference, target collection
    pub reference_target: Option<String>,
}

/// BSON type representation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum BsonType {
    Double,
    String,
    Object,        // Embedded document
    Array,
    BinData,
    ObjectId,
    Bool,
    Date,
    Null,
    Regex,
    DBPointer,
    JavaScript,
    Symbol,
    CodeWScope,
    Int32,
    Timestamp,
    Int64,
    Decimal128,
    MinKey,
    MaxKey,
}

/// Schema inference for schema-less collections
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaInference {
    /// Total documents analyzed
    pub documents_analyzed: i64,
    /// Confidence score (0.0 - 1.0)
    pub confidence: f64,
    /// Whether schema is consistent across documents
    pub is_consistent: bool,
    /// Common field patterns detected
    pub patterns: Vec<FieldPattern>,
    /// Detected document types (if using pattern-based typing)
    pub document_types: Vec<DocumentTypeDefinition>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FieldPattern {
    /// Pattern name (e.g., "email", "date", "objectId")
    pub name: String,
    /// Fields matching this pattern
    pub fields: Vec<String>,
    /// Confidence score
    pub confidence: f32,
}

/// Document type definition (for schema-less collections)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentTypeDefinition {
    /// Type name (inferred)
    pub name: String,
    /// Percentage of documents matching this type
    pub percentage: f64,
    /// Fields present in this type
    pub fields: Vec<String>,
    /// Example document
    pub example: serde_json::Value,
}
```

### 3. Relationship Detection for Document Databases

```rust
/// Extended relationship metadata for document databases
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentRelationshipMetadata {
    /// Base relationship metadata
    #[serde(flatten)]
    pub base: RelationshipMetadata,
    /// Relationship type specific to document databases
    pub document_relationship_type: DocumentRelationshipType,
    /// Field path containing reference
    pub reference_field_path: Option<String>,
    /// Array field containing references
    pub array_reference_field: Option<String>,
    /// Embedded document relationship
    pub embedded_relationship: Option<EmbeddedRelationship>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DocumentRelationshipType {
    /// DBRef-style reference
    DBRef,
    /// Manual reference (storing _id as value)
    ManualReference,
    /// Embedded document (one-to-one)
    EmbeddedOne,
    /// Embedded documents in array (one-to-many)
    EmbeddedMany,
    /// Parent reference (storing parent _id)
    ParentReference,
    /// Child reference (array of child _ids)
    ChildReference,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmbeddedRelationship {
    /// Field path to embedded documents
    pub field_path: String,
    /// Whether embedded as array
    pub is_array: bool,
    /// Typical embedded document structure
    pub structure: EmbeddedStructure,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EmbeddedStructure {
    /// Single embedded document
    Single,
    /// Array of embedded documents
    Array,
    /// Nested array (arrays within arrays)
    NestedArray,
    /// Mixed structure
    Mixed,
}
```

### 4. Query Adaptation

```rust
/// Container data response (works for tables and collections)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContainerData {
    /// Field/column names
    pub fields: Vec<String>,
    /// Rows/documents
    pub rows: Vec<Vec<serde_json::Value>>,
    /// Total count
    pub total_count: usize,
    /// Whether rows are homogeneous (same fields)
    pub is_homogeneous: bool,
    /// For document DB: fields that appear in some rows only
    pub sparse_fields: Option<Vec<String>>,
}
```

### 5. Configuration Changes

```rust
/// Extended connection configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ConnectionConfig {
    SQLite(SQLiteConfig),
    PostgreSQL(PostgreSQLConfig),
    MySQL(MySQLConfig),
    MongoDB(MongoDBConfig),      // NEW
    CouchDB(CouchDBConfig),      // NEW
    // ... future database types
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MongoDBConfig {
    /// Connection string URI
    pub uri: String,
    /// Database name
    pub database: String,
    /// Authentication database (default: admin)
    pub auth_database: Option<String>,
    /// Username
    pub username: Option<String>,
    #[serde(skip_serializing)]
    pub password: Option<String>,
    /// Authentication mechanism
    pub auth_mechanism: Option<MongoAuthMechanism>,
    /// SSL/TLS
    pub use_tls: bool,
    /// TLS allow invalid certificates
    pub tls_allow_invalid_certificates: bool,
    /// SSH tunnel (for remote databases)
    pub ssh_tunnel: Option<SshConfig>,
    /// Connection timeout in seconds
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

### 6. AI Prompting Changes

**Current (relational):**

```rust
let prompt = format!(
    "Analyze this table '{}' with columns:\n{}",
    table.name,
    columns.iter()
        .map(|c| format!("- {}: {}, {}", c.name, c.data_type, c.is_nullable))
        .collect::<Vec<_>>()
        .join("\n")
);
```

**Required (document):**

```rust
let prompt = format!(
    "Analyze this MongoDB collection '{}':\n\
    - Document count: {}\n\
    - Average fields per document: {}\n\
    - Common fields: {}\n\
    - Document types detected: {}\n\
    - Embedded structures: {}\n\
    - Reference patterns: {}",
    collection.name,
    collection.estimated_document_count.unwrap_or(0),
    collection.avg_field_count.unwrap_or(0),
    collection.common_fields.join(", "),
    collection.document_types.iter()
        .map(|t| format!("{} ({}%)", t.name, t.percentage))
        .collect::<Vec<_>>()
        .join(", "),
    collection.embedded_fields.join(", "),
    collection.reference_patterns.join(", ")
);
```

---

## Implementation Strategy

### Phase 1: Foundation (Architecture Refactoring)

**Goal:** Make the architecture database-category agnostic.

**Tasks:**

1. Introduce `DatabaseCategory` enum
2. Create `ContainerMetadata` enum wrapping `TableMetadata` and `CollectionMetadata`
3. Create `ContainerStructure` enum for different structures
4. Add `provider_category()` method to trait
5. Update frontend to handle both tables and collections
6. Update UI terminology to be database-agnostic

**Effort:** 40-60 hours

**Risk:** Medium - Breaking changes to existing providers

---

### Phase 2: MongoDB Provider Implementation

**Goal:** Implement core MongoDB provider.

**Dependencies:**

```toml
[dependencies]
mongodb = "3.0"              # Async MongoDB driver
bson = "2.0"                  # BSON serialization
tokio = { version = "1", features = ["full"] }
serde_json = "1.0"
```

**Implementation:**

```rust
use mongodb::{Client, options::ClientOptions};
use bson::{Document, Bson};
use async_trait::async_trait;

pub struct MongoDBProvider {
    client: Option<Client>,
    database: Option<mongodb::Database>,
    config: Option<MongoDBConfig>,
    read_only: bool,
}

#[async_trait]
impl DatabaseProvider for MongoDBProvider {
    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()> {
        let mongo_config = match config {
            ConnectionConfig::MongoDB(cfg) => cfg,
            _ => return Err(DbError::Config("Invalid config".to_string())),
        };

        // Parse connection string
        let mut options = ClientOptions::parse(&mongo_config.uri).await?;

        // Configure authentication
        if let (Some(user), Some(pass)) = (&mongo_config.username, &mongo_config.password) {
            options.credential = Some(mongodb::options::Credential::builder()
                .username(user)
                .password(pass)
                .build());
        }

        // Connect
        let client = Client::with_options(options)?;
        self.client = Some(client.clone());

        // Get database
        let db = client.database(&mongo_config.database);
        self.database = Some(db);
        self.config = Some(mongo_config);

        Ok(())
    }

    async fn get_containers(&self) -> DbResult<Vec<ContainerMetadata>> {
        let db = self.database.as_ref().ok_or_else(|| DbError::Connection("Not connected".to_string()))?;

        // List collections
        let collections = db.list_collection_names(None).await?;

        let mut result = Vec::new();
        for name in collections {
            let stats = self.get_collection_stats(&name).await?;
            result.push(ContainerMetadata::Collection(CollectionMetadata {
                name: name.clone(),
                database: db.name().to_string(),
                collection_type: CollectionType::Collection,
                estimated_document_count: stats.document_count,
                size_bytes: stats.size_bytes,
                avg_document_size: stats.avg_size,
                is_capped: false,  // TODO: Detect capped collections
                capped_max_size: None,
                validation_rules: None,
                comment: None,
            }));
        }

        Ok(result)
    }

    async fn get_container_structure(&self, collection: &str) -> DbResult<ContainerStructure> {
        let db = self.database.as_ref().ok_or_else(|| DbError::Connection("Not connected".to_string()))?;
        let coll = db.collection::<Document>(collection);

        // Sample documents to infer schema
        let sample_size = 100;
        let sample: Vec<Document> = coll
            .find(None, None)
            .await
            .map_err(|e| DbError::Query(e.to_string()))?
            .take(sample_size)
            .try_collect()
            .await
            .map_err(|e| DbError::Query(e.to_string()))?;

        // Analyze fields
        let field_analyzer = FieldAnalyzer::new(sample);
        let fields = field_analyzer.analyze_fields()?;
        let schema_inference = field_analyzer.infer_schema()?;

        Ok(ContainerStructure::Document {
            fields,
            sample_document: sample.first().cloned().unwrap_or_default(),
            schema_inference,
        })
    }

    async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
        // TODO: Implement reference pattern detection
        // 1. Look for fields named like "*_id"
        // 2. Look for DBRef structures
        // 3. Look for arrays of references
        // 4. Detect embedded relationships
        Ok(vec![])
    }

    // ... implement remaining methods
}
```

**Effort:** 80-120 hours

---

### Phase 3: Schema Inference Engine

**Goal:** Build intelligent schema inference for schema-less collections.

**Key Features:**

```rust
pub struct SchemaInferenceEngine {
    sample_size: usize,
    confidence_threshold: f64,
}

impl SchemaInferenceEngine {
    /// Analyze sample documents and infer schema
    pub fn infer_schema(&self, documents: Vec<Document>) -> DbResult<SchemaInference> {
        // 1. Collect all unique fields
        // 2. Determine data types for each field
        // 3. Calculate presence percentage
        // 4. Detect patterns
        // 5. Identify document types
        // 6. Calculate confidence
    }

    /// Detect document types (pattern-based typing)
    pub fn detect_document_types(&self, documents: Vec<Document>) -> DbResult<Vec<DocumentTypeDefinition>> {
        // Group documents by field patterns
        // Each pattern = a "document type"
        // E.g., User documents have {name, email}, Order documents have {userId, total}
    }

    /// Detect field patterns
    pub fn detect_patterns(&self, field_name: &str, values: &[Bson]) -> Vec<FieldPattern> {
        // Detect: email, date, objectId, url, phone, etc.
        // Use regex and type analysis
    }

    /// Detect reference patterns
    pub fn detect_references(&self, field_name: &str, values: &[Bson]) -> Option<ReferenceTarget> {
        // Look for ObjectId values referencing other collections
        // Look for field names ending in "_id"
        // Look for DBRef structures
    }
}
```

**Effort:** 60-80 hours

---

### Phase 4: Relationship Detection

**Goal:** Detect relationships in document databases.

**Challenges:**

- No foreign key constraints
- References are manual patterns
- Embedded documents vs. references
- Array references

**Approach:**

```rust
pub struct DocumentRelationshipDetector {
    db: mongodb::Database,
}

impl DocumentRelationshipDetector {
    pub async fn detect_relationships(&self) -> DbResult<Vec<DocumentRelationshipMetadata>> {
        let mut relationships = Vec::new();

        // 1. Detect manual references (*_id fields)
        relationships.extend(self.detect_manual_references().await?);

        // 2. Detect DBRef patterns
        relationships.extend(self.detect_dbref_patterns().await?);

        // 3. Detect embedded document relationships
        relationships.extend(self.detect_embedded_relationships().await?);

        // 4. Detect array references
        relationships.extend(self.detect_array_references().await?);

        Ok(relationships)
    }

    /// Detect fields named "*_id" containing ObjectId
    async fn detect_manual_references(&self) -> DbResult<Vec<DocumentRelationshipMetadata>> {
        // For each collection
        //   For each field ending in "_id"
        //     Check if values are ObjectId
        //     Check if field name matches another collection
        //     Create relationship metadata
    }

    /// Detect DBRef structures
    async fn detect_dbref_patterns(&self) -> DbResult<Vec<DocumentRelationshipMetadata>> {
        // Look for fields with DBRef structure:
        // { "$ref": "collection", "$id": ObjectId(...) }
    }

    /// Detect embedded document relationships
    async fn detect_embedded_relationships(&self) -> DbResult<Vec<DocumentRelationshipMetadata>> {
        // Look for fields containing documents
        // Create "embedded" relationship metadata
    }
}
```

**Effort:** 40-60 hours

---

### Phase 5: AI Prompt Adaptation

**Goal:** Adapt AI prompts for document databases.

**Changes:**

1. **New prompt templates:**

   ```rust
   // src-tauri/src/ai/prompts/document_prompts.rs

   pub struct CollectionExplanationPrompt {
       collection: CollectionMetadata,
       fields: Vec<FieldMetadata>,
       schema_inference: SchemaInference,
       relationships: Vec<DocumentRelationshipMetadata>,
   }

   impl PromptTemplate for CollectionExplanationPrompt {
       fn render(&self) -> String {
           format!(
               "Analyze this MongoDB collection:\n\
                Name: {}\n\
                Document count: {}\n\
                Schema consistency: {} ({}% confidence)\n\
                \n\
                Field Analysis:\n\
                {}\n\
                \n\
                Document Types Detected:\n\
                {}\n\
                \n\
                Relationships:\n\
                {}",
               self.collection.name,
               self.collection.estimated_document_count.unwrap_or(0),
               self.schema_inference.is_consistent,
               (self.schema_inference.confidence * 100.0) as i32,
               self.format_fields(),
               self.format_document_types(),
               self.format_relationships()
           )
       }
   }
   ```

2. **Field-level prompts:**

   ```rust
   pub struct FieldExplanationPrompt {
       field: FieldMetadata,
       sample_values: Vec<serde_json::Value>,
   }
   ```

3. **Relationship prompts:**
   ```rust
   pub struct DocumentRelationshipPrompt {
       relationship: DocumentRelationshipMetadata,
       field: FieldMetadata,
   }
   ```

**Effort:** 30-40 hours

---

### Phase 6: Frontend Updates

**Goal:** Update UI to handle document databases.

**Changes:**

1. **Database category selector:**

   ```typescript
   <DatabaseTypeSelector
     options={[
       { value: 'relational', label: 'Relational (PostgreSQL, MySQL)' },
       { value: 'document', label: 'Document (MongoDB)' },
     ]}
   />
   ```

2. **Container terminology:**

   ```typescript
   const containerLabel =
     databaseCategory === "document" ? "Collections" : "Tables";
   ```

3. **Schema tree adaptation:**

   ```typescript
   // Show document types instead of just columns
   <SchemaTreeNode>
     {databaseCategory === 'document' ? (
       <>
         <DocumentTypesList types={collection.document_types} />
         <FieldsList fields={collection.fields} />
       </>
     ) : (
       <ColumnsList columns={table.columns} />
     )}
   </SchemaTreeNode>
   ```

4. **Query interface:**
   ```typescript
   // For MongoDB, show MQL instead of SQL
   {databaseCategory === 'document' ? (
     <MQLQueryEditor />
   ) : (
     <SQLQueryEditor />
   )}
   ```

**Effort:** 40-60 hours

---

### Phase 7: Testing

**Goal:** Comprehensive testing for MongoDB provider.

**Test Environment:**

```yaml
# docker-compose-mongodb.yml
version: "3.8"
services:
  mongodb:
    image: mongo:7
    environment:
      MONGO_INITDB_ROOT_USERNAME: testuser
      MONGO_INITDB_ROOT_PASSWORD: testpass
    ports:
      - "27017:27017"
    volumes:
      - ./mongo-init.js:/docker-entrypoint-initdb.d/mongo-init.js:ro
```

**Test Data:**

```javascript
// mongo-init.js
db = db.getSibling("testdb");

// Users collection
db.users.insertMany([
  {
    name: "Alice",
    email: "alice@example.com",
    age: 30,
    address: { city: "NYC" },
  },
  { name: "Bob", email: "bob@example.com", age: 25 },
  {
    name: "Charlie",
    email: "charlie@example.com",
    age: 35,
    tags: ["developer", "gamer"],
  },
]);

// Orders collection with references
db.orders.insertMany([
  {
    userId: ObjectId(),
    total: 100,
    items: [{ productId: ObjectId(), quantity: 2 }],
  },
  { userId: ObjectId(), total: 200, status: "pending" },
]);

// Capped collection
db.createCollection("logs", { capped: true, size: 10000 });
```

**Test Coverage:**

- Connection (5 tests)
- Collection introspection (8 tests)
- Schema inference (12 tests)
- Field metadata (10 tests)
- Relationship detection (8 tests)
- Statistics (6 tests)
- Indexes (4 tests)

**Effort:** 30-40 hours

---

## Effort Estimation

### Total Effort Breakdown

| Phase     | Tasks                    | Hours             | Complexity | Risk   |
| --------- | ------------------------ | ----------------- | ---------- | ------ |
| 1         | Architecture refactoring | 40-60             | Medium     | Medium |
| 2         | MongoDB provider         | 80-120            | High       | High   |
| 3         | Schema inference         | 60-80             | High       | Medium |
| 4         | Relationship detection   | 40-60             | High       | Medium |
| 5         | AI prompt adaptation     | 30-40             | Medium     | Low    |
| 6         | Frontend updates         | 40-60             | Medium     | Low    |
| 7         | Testing                  | 30-40             | Low        | Low    |
| **Total** | **7 phases**             | **320-460 hours** |            |        |

### Effort by Component

| Component                        | Effort | Percentage |
| -------------------------------- | ------ | ---------- |
| Backend architecture refactoring | 40-60  | 13-19%     |
| MongoDB provider implementation  | 80-120 | 25-38%     |
| Schema inference engine          | 60-80  | 19-25%     |
| Relationship detection           | 40-60  | 13-19%     |
| AI prompt changes                | 30-40  | 9-13%      |
| Frontend UI updates              | 40-60  | 13-19%     |
| Testing and documentation        | 30-40  | 9-13%      |

### Timeline (Parallel Work)

With **2 developers** working in parallel:

| Phase     | Duration       | Dependencies |
| --------- | -------------- | ------------ |
| 1         | 1-1.5 weeks    | None         |
| 2         | 2-3 weeks      | Phase 1      |
| 3         | 1.5-2 weeks    | Phase 2      |
| 4         | 1-1.5 weeks    | Phase 2, 3   |
| 5         | 1 week         | Phase 3      |
| 6         | 1-1.5 weeks    | Phase 1      |
| 7         | 1 week         | All phases   |
| **Total** | **9-12 weeks** |              |

**With 1 developer:** 18-24 weeks

---

## Phased Implementation Plan

### Phase 1: Foundation (Week 1-1.5)

**Deliverables:**

- `DatabaseCategory` enum
- `ContainerMetadata` wrapper types
- `ContainerStructure` enum
- Updated `DatabaseProvider` trait
- Frontend container-agnostic terminology

**Acceptance Criteria:**

- Existing providers still work
- UI shows "Containers" instead of "Tables" when appropriate
- No breaking changes to existing functionality

---

### Phase 2: MongoDB Provider (Week 3-6)

**Deliverables:**

- `MongoDBProvider` implementation
- `MongoDBConfig` structure
- Connection, disconnection, testing
- Basic collection listing
- Document sampling

**Acceptance Criteria:**

- Can connect to MongoDB
- Can list collections
- Can sample documents
- 22 integration tests passing

---

### Phase 3: Schema Inference (Week 5-7)

**Deliverables:**

- `SchemaInferenceEngine`
- `FieldMetadata` for document databases
- `DocumentTypeDefinition`
- Field pattern detection
- Document type clustering

**Acceptance Criteria:**

- Accurately infers schema from sample
- Detects common field types
- Identifies document types
- 12 tests passing

---

### Phase 4: Relationships (Week 7-8)

**Deliverables:**

- `DocumentRelationshipDetector`
- `DocumentRelationshipMetadata`
- Reference pattern detection
- Embedded relationship detection
- Relationship visualization in UI

**Acceptance Criteria:**

- Detects manual references (\*\_id)
- Detects DBRef patterns
- Detects embedded relationships
- 8 tests passing

---

### Phase 5: AI Prompts (Week 8)

**Deliverables:**

- `CollectionExplanationPrompt`
- `FieldExplanationPrompt` for document fields
- `DocumentRelationshipPrompt`
- Updated onboarding prompts

**Acceptance Criteria:**

- AI explains collections accurately
- Handles schema-less nature
- Identifies document types
- 10 tests passing

---

### Phase 6: Frontend (Week 8-9)

**Deliverables:**

- Database category selection
- MongoDB connection form
- Collection detail view
- Document type display
- Field metadata display

**Acceptance Criteria:**

- Can connect to MongoDB from UI
- Collections display correctly
- Document types shown
- Fields display with types and presence %

---

### Phase 7: Testing & Polish (Week 10)

**Deliverables:**

- Comprehensive integration tests
- Docker test environment
- Documentation
- Performance optimization
- Bug fixes

**Acceptance Criteria:**

- All tests passing
- Performance acceptable (< 2s for schema load)
- Documentation complete
- No critical bugs

---

## MongoDB-Specific Considerations

### Connection String Parsing

MongoDB uses complex connection strings:

```
mongodb://[username:password@]host1[:port1][,host2[:port2],...]/database[?options]
```

**Examples:**

| Type        | Connection String                                             |
| ----------- | ------------------------------------------------------------- |
| Local       | `mongodb://localhost:27017/testdb`                            |
| Auth        | `mongodb://user:pass@localhost:27017/testdb?authSource=admin` |
| Replica Set | `mongodb://host1:27017,host2:27017/testdb?replicaSet=mySet`   |
| SRV         | `mongodb+srv://cluster.example.com/testdb`                    |
| TLS         | `mongodb://localhost:27017/testdb?tls=true`                   |

**Kno must parse:**

- Standard format
- SRV format (DNS seedlist)
- Replica sets
- Auth mechanisms
- TLS options

### Collection Types

MongoDB has different collection types:

| Type        | Description               | Detection                                |
| ----------- | ------------------------- | ---------------------------------------- |
| Regular     | Standard collection       | Default                                  |
| Capped      | Fixed-size, auto-rollover | `listCollections` returns `capped: true` |
| View        | Read-only view            | `type: "view"`                           |
| Time Series | Optimized for time data   | `type: "timeseries"`                     |

### Index Considerations

MongoDB indexes are different:

```rust
pub struct MongoIndexMetadata {
    pub name: String,
    pub collection_name: String,
    pub keys: Vec<(String, IndexDirection)>,
    pub is_unique: bool,
    pub is_sparse: bool,
    pub is_ttl: bool,
    pub ttl_seconds: Option<i32>,
    pub is_partial: bool,
    pub partial_filter: Option<serde_json::Value>,
    pub is_wildcard: bool,  // MongoDB 4.2+
    pub is_array: bool,     // Array indexes (MongoDB 5.0+)
}

pub enum IndexDirection {
    Ascending(1),
    Descending(-1),
    Text("text"),
    Hashed("hashed"),
    Geo2d("2d"),
    Geo2dsphere("2dsphere"),
}
```

### Aggregation Pipeline

Instead of SQL joins, MongoDB uses aggregation:

```javascript
// SQL-style join equivalent
db.orders.aggregate([
  {
    $lookup: {
      from: "users",
      localField: "userId",
      foreignField: "_id",
      as: "user",
    },
  },
  {
    $unwind: "$user",
  },
]);
```

**Kno must:**

- Detect `$lookup` stages
- Infer relationships from pipeline
- Explain aggregation to users

---

## Other Document Databases

### CouchDB

**Differences from MongoDB:**

| Feature        | MongoDB          | CouchDB            |
| -------------- | ---------------- | ------------------ |
| Query language | MQL              | Mango Query (JSON) |
| Consistency    | Strong (primary) | Eventual (default) |
| Protocol       | Binary           | HTTP/REST          |
| Offline        | No               | Yes (sync)         |
| Schema         | Schema-less      | Schema-less        |

**Integration Effort:** 60-80 hours (after MongoDB foundation)

**Key Changes:**

- HTTP-based client (not wire protocol)
- Different query language
- Map/reduce views
- Replication/sync APIs

### Amazon DocumentDB

**Compatibility:**

- MongoDB-compatible (3.6, 4.0, 5.0)
- Uses MongoDB drivers
- Missing some features (change streams, some aggregations)

**Integration Effort:** 20-30 hours (after MongoDB)

**Key Changes:**

- Use existing MongoDB provider
- Detect and handle missing features
- Test for DocumentDB-specific limitations

### Firebase Firestore

**Differences:**

| Feature      | MongoDB | Firestore                       |
| ------------ | ------- | ------------------------------- |
| Real-time    | No      | Yes                             |
| Offline      | No      | Yes                             |
| Hierarchical | No      | Yes (collections → collections) |
| Queries      | Rich    | Limited (no OR, no negation)    |

**Integration Effort:** 80-100 hours (separate provider)

**Key Challenges:**

- No schema introspection API
- Must query to discover structure
- Hierarchical data model
- Different query capabilities

### Elasticsearch

**Differences:**

| Feature   | MongoDB         | Elasticsearch                  |
| --------- | --------------- | ------------------------------ |
| Primary   | Document store  | Search engine                  |
| Schema    | Schema-less     | Mapping (typed)                |
| Query     | MQL             | Query DSL (JSON)               |
| Strengths | CRUD operations | Full-text search, aggregations |

**Integration Effort:** 100-120 hours (separate provider)

**Key Challenges:**

- Search-focused, not database
- Mapping instead of schema
- Complex aggregation DSL
- Index-based architecture

---

## Recommendations

### Priority Order

1. **Phase 1: Foundation** - Must do first (enables all document DBs)
2. **Phase 2: MongoDB** - Most popular document database
3. **Phase 3: Schema Inference** - Critical for good UX
4. **Phase 4: Relationships** - Important for comprehension
5. **Phase 5: AI Prompts** - Leverage existing AI infrastructure
6. **Phase 6: Frontend** - Required for user-facing features
7. **Phase 7: Testing** - Quality assurance

### Quick Win Strategy

For **MVP MongoDB support**:

1. **Reuse existing metadata** with new terminology
2. **Skip complex schema inference** (just show sample documents)
3. **Skip relationship detection** (show fields only)
4. **Basic AI prompts** (explain collection, not fields)

**Reduced effort:** 120-160 hours (instead of 320-460)

### Long-Term Strategy

After MongoDB is complete:

1. **CouchDB** - Extend MongoDB patterns (60-80 hours)
2. **DocumentDB** - Use MongoDB provider (20-30 hours)
3. **Firestore** - Separate implementation (80-100 hours)
4. **Elasticsearch** - Separate implementation (100-120 hours)

**Total for all document DBs:** 580-780 hours (after MongoDB)

---

## See Also

- [Database Connection Methods](./DATABASE_CONNECTION_METHODS.md) - Connection strategies
- [Giant Database Handling](./GIANT_DATABASE_HANDLING.md) - Large database strategies
- [PostgreSQL-Support.md](./PostgreSQL-Support.md) - Relational database implementation example
