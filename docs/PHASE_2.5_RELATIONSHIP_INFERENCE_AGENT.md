# Phase 2.5: Relationship Inference Agent

**Status**: ✅ **COMPLETE** (2026-01-21)

**Dependencies**: Phase 2.1 (LLM Provider Abstraction), Phase 2.3 (Prompt Template System), Phase 1.6 (Knowledge Store)

---

## Overview

Phase 2.5 implements the `RelationshipInferenceAgent`, a specialized AI agent that uses LLM providers to analyze and explain database relationships. The agent can explain explicit foreign key relationships, infer implicit relationships from naming patterns, and analyze relationship networks around central tables.

Key capabilities:

1. **Relationship Explanation** - Describe what a relationship represents in business terms
2. **Cardinality Analysis** - Identify one-to-one, one-to-many, many-to-many relationships
3. **Lifecycle Behavior** - Explain cascade, restrict, and other referential integrity behaviors
4. **Implicit Relationship Inference** - Detect likely relationships from column naming patterns
5. **Network Analysis** - Explain how tables relate to each other in the schema
6. **Confidence Scoring** - Quantify certainty in inferred relationships

---

## Architecture

### Component Diagram

```mermaid
graph TB
    subgraph "Application Layer"
        UI[User Interface]
        Commands[Tauri Commands]
    end

    subgraph "Relationship Inference Agent"
        Agent[RelationshipInferenceAgent]
        Config[InferenceConfig]
        Result[RelationshipInterpretation]
        Implicit[ImplicitRelationship]
    end

    subgraph "Prompt System"
        RelPrompt[ExplainRelationshipPrompt]
        InferPrompt[InferImplicitRelationshipsPrompt]
        NetworkPrompt[ExplainRelationshipNetworkPrompt]
    end

    subgraph "AI Layer"
        Provider[LLM Provider]
        Context[Context Manager]
    end

    subgraph "Storage Layer"
        KnowledgeStore[Knowledge Store]
        Cache[Explanation Cache]
    end

    subgraph "Data Layer"
        Metadata[RelationshipMetadata]
        TableMeta[EnrichedTableMetadata]
        Fingerprint[Schema Fingerprint]
    end

    UI --> Commands
    Commands --> Agent
    Agent --> Config
    Agent --> Result
    Agent --> Implicit

    Agent --> RelPrompt
    Agent --> InferPrompt
    Agent --> NetworkPrompt

    RelPrompt --> Provider
    InferPrompt --> Provider
    NetworkPrompt --> Provider

    Provider --> Context

    Agent --> KnowledgeStore
    KnowledgeStore --> Cache
    Agent --> Fingerprint
    Agent --> Metadata
    Agent --> TableMeta
```

### Relationship Analysis Flow

```mermaid
sequenceDiagram
    participant Client
    participant Agent as RelationshipInferenceAgent
    participant Cache as KnowledgeStore
    participant Prompt as PromptTemplate
    participant LLM as LLM Provider

    Client->>Agent: explain_relationship(from, to, relationship)

    Note over Agent: Check Cache
    Agent->>Cache: get_explanation(entity_id, fingerprint)

    alt Cache Hit
        Cache-->>Agent: cached explanation
        Agent->>Agent: extract_cardinality()
        Agent->>Agent: extract_lifecycle()
        Agent-->>Client: RelationshipInterpretation
    else Cache Miss
        Agent->>Prompt: ExplainRelationshipPrompt::new(...)
        Prompt-->>Agent: messages
        Agent->>LLM: complete(request)
        LLM-->>Agent: response

        Agent->>Agent: extract_confidence()
        Agent->>Agent: extract_cardinality()
        Agent->>Agent: extract_lifecycle()

        Agent->>Cache: save_explanation(data)
        Agent-->>Client: RelationshipInterpretation
    end
```

---

## API Reference

### RelationshipInferenceAgent

The main agent struct that orchestrates relationship analysis.

```rust
pub struct RelationshipInferenceAgent<P: LLMProvider> {
    provider: Arc<P>,
    knowledge_store: Option<Arc<KnowledgeStore>>,
    config: RelationshipInferenceConfig,
}
```

#### Constructor Methods

```rust
// Create agent without caching
let agent = RelationshipInferenceAgent::new(provider);

// Create agent with knowledge store for caching
let agent = RelationshipInferenceAgent::with_knowledge_store(provider, knowledge_store);

// Configure the agent
let agent = agent.with_config(config);
```

#### Core Methods

##### `explain_relationship`

Generates an explanation for a database relationship.

```rust
pub async fn explain_relationship(
    &self,
    from_table: String,
    to_table: String,
    relationship: RelationshipMetadata,
    from_table_info: Option<EnrichedTableMetadata>,
    to_table_info: Option<EnrichedTableMetadata>,
    workspace_id: &str,
    fingerprint: &str,
) -> Result<RelationshipInterpretation, DbError>
```

**Parameters:**

- `from_table` - Source table name
- `to_table` - Target table name
- `relationship` - Relationship metadata (foreign key info)
- `from_table_info` - Optional enriched metadata for source table
- `to_table_info` - Optional enriched metadata for target table
- `workspace_id` - Workspace identifier for caching
- `fingerprint` - Schema fingerprint for cache invalidation

**Returns:** `RelationshipInterpretation` containing explanation, cardinality, and lifecycle behavior.

##### `infer_implicit_relationships`

Analyzes a table to detect likely relationships based on naming patterns.

```rust
pub async fn infer_implicit_relationships(
    &self,
    table: EnrichedTableMetadata,
    all_tables: Vec<String>,
    workspace_id: &str,
    fingerprint: &str,
) -> Result<Vec<ImplicitRelationship>, DbError>
```

**Returns:** Vector of `ImplicitRelationship` structs representing likely foreign keys.

##### `explain_relationship_network`

Explains how a central table relates to other tables in the database.

```rust
pub async fn explain_relationship_network(
    &self,
    central_table: String,
    related_tables: Vec<(String, RelationshipType, String)>,
    workspace_id: &str,
    fingerprint: &str,
) -> Result<RelationshipInterpretation, DbError>
```

**Parameters:**

- `central_table` - The table to analyze as the center of the network
- `related_tables` - List of tuples: (table_name, relationship_type, via_column)

---

## Data Types

### RelationshipInferenceConfig

Configuration for the inference agent.

```rust
pub struct RelationshipInferenceConfig {
    /// Model identifier (e.g., "anthropic/claude-sonnet-4.5")
    pub model: String,

    /// Temperature for LLM completions (0.0 - 1.0)
    pub temperature: f32,

    /// Maximum tokens for completions
    pub max_tokens: u32,

    /// Whether to cache explanations
    pub enable_caching: bool,

    /// Minimum confidence threshold for implicit relationships (0.0 - 1.0)
    pub min_confidence_threshold: f32,
}

impl Default for RelationshipInferenceConfig {
    fn default() -> Self {
        Self {
            model: "anthropic/claude-sonnet-4.5".to_string(),
            temperature: 0.3,
            max_tokens: 1500,
            enable_caching: true,
            min_confidence_threshold: 0.6,
        }
    }
}
```

### RelationshipInterpretation

Result returned by relationship analysis methods.

```rust
pub struct RelationshipInterpretation {
    /// The explanation text
    pub explanation: String,

    /// Evidence citations from the schema
    pub evidence: Vec<String>,

    /// Confidence score (0.0 - 1.0)
    pub confidence: f32,

    /// Whether this result came from cache
    pub from_cache: bool,

    /// The fingerprint used for caching
    pub fingerprint: Option<String>,

    /// Inferred cardinality
    pub cardinality: Option<RelationshipType>,

    /// Lifecycle behavior (CASCADE, RESTRICT, etc.)
    pub lifecycle: Option<String>,
}
```

### ImplicitRelationship

Represents an inferred relationship from naming patterns.

```rust
pub struct ImplicitRelationship {
    /// Column name that appears to be a foreign key
    pub column_name: String,

    /// Likely target table
    pub target_table: String,

    /// Confidence in this inference (0.0 - 1.0)
    pub confidence: f32,

    /// Reasoning for the inference
    pub reason: String,
}
```

---

## Cardinality Detection

The agent extracts cardinality information from LLM responses:

| Pattern                         | RelationshipType |
| ------------------------------- | ---------------- |
| "one-to-one" / "one to one"     | `OneToOne`       |
| "one-to-many" / "one to many"   | `OneToMany`      |
| "many-to-one" / "many to one"   | `ManyToOne`      |
| "many-to-many" / "many to many" | `ManyToMany`     |

### Cardinality Meaning

- **One-to-One**: Each record in table A corresponds to exactly one record in table B
- **One-to-Many**: One record in table A can have many related records in table B
- **Many-to-One**: Many records in table A relate to one record in table B (inverse of one-to-many)
- **Many-to-Many**: Records in both tables can have multiple related records (typically via junction table)

---

## Lifecycle Behavior Detection

The agent identifies referential integrity behaviors:

| Pattern     | Behavior                                                |
| ----------- | ------------------------------------------------------- |
| "cascade"   | `CASCADE` - Delete/update related records automatically |
| "restrict"  | `RESTRICT` - Prevent operation if related records exist |
| "set null"  | `SET NULL` - Set foreign key to NULL on delete          |
| "no action" | `NO ACTION` - Database default behavior                 |

---

## Implicit Relationship Inference

The agent can detect likely foreign key relationships from column naming patterns.

### Expected LLM Response Format

The LLM is prompted to return implicit relationships in this format:

```
- `column_name` -> `table_name` (confidence: High/Medium/Low, reason: ...)
```

### Parsing Logic

```rust
fn parse_implicit_relationships(content: &str) -> Vec<ImplicitRelationship> {
    // Parse lines starting with - or *
    // Extract column name, target table, confidence, and reason
    // Filter by confidence threshold
}
```

### Common Patterns Detected

| Column Pattern | Likely Target                 | Confidence |
| -------------- | ----------------------------- | ---------- |
| `user_id`      | `users`                       | High       |
| `author_id`    | `users`                       | Medium     |
| `parent_id`    | Same table (self-referential) | Medium     |
| `category_id`  | `categories`                  | High       |
| `*_uuid`       | Table matching prefix         | Medium     |

---

## Confidence Filtering

Implicit relationships are filtered by the `min_confidence_threshold` config:

```rust
// Only return relationships with confidence >= 0.6 (Medium or higher)
let config = RelationshipInferenceConfig {
    min_confidence_threshold: 0.6,
    ..Default::default()
};

let agent = RelationshipInferenceAgent::new(provider)
    .with_config(config);

// Low confidence relationships (0.3) are filtered out
let relationships = agent.infer_implicit_relationships(table, all_tables, "ws", "fp").await?;
```

---

## Usage Examples

### Explain an Explicit Relationship

```rust
use std::sync::Arc;
use crate::ai::agents::RelationshipInferenceAgent;
use crate::ai::providers::VercelAIGatewayProvider;
use crate::database::metadata::{RelationshipMetadata, RelationshipType};

let provider = Arc::new(VercelAIGatewayProvider::new("api-key"));
let agent = RelationshipInferenceAgent::new(provider);

let relationship = RelationshipMetadata {
    id: "fk_posts_user_id".to_string(),
    from_table: "posts".to_string(),
    from_column: "user_id".to_string(),
    to_table: "users".to_string(),
    to_column: "id".to_string(),
    is_explicit: true,
    relationship_type: RelationshipType::ManyToOne,
    confidence: None,
};

let result = agent.explain_relationship(
    "posts".to_string(),
    "users".to_string(),
    relationship,
    None, // Optional: enriched table metadata
    None,
    "workspace_123",
    &fingerprint
).await?;

println!("Explanation: {}", result.explanation);
println!("Cardinality: {:?}", result.cardinality);  // Some(ManyToOne)
println!("Lifecycle: {:?}", result.lifecycle);       // Some("CASCADE")
println!("Confidence: {}", result.confidence);
```

### Infer Implicit Relationships

```rust
let table = /* EnrichedTableMetadata for posts table */;
let all_tables = vec!["users", "posts", "comments", "categories"]
    .into_iter()
    .map(String::from)
    .collect();

let implicit = agent.infer_implicit_relationships(
    table,
    all_tables,
    "workspace_123",
    &fingerprint
).await?;

for rel in implicit {
    println!("{} -> {} (confidence: {}, reason: {})",
        rel.column_name,
        rel.target_table,
        rel.confidence,
        rel.reason
    );
}

// Output:
// user_id -> users (confidence: 0.9, reason: Column name matches table name pattern)
// category_id -> categories (confidence: 0.9, reason: Standard FK naming)
```

### Analyze Relationship Network

```rust
use crate::database::metadata::RelationshipType;

// Analyze how the users table relates to other tables
let related = vec![
    ("posts".to_string(), RelationshipType::OneToMany, "user_id".to_string()),
    ("comments".to_string(), RelationshipType::OneToMany, "user_id".to_string()),
    ("profiles".to_string(), RelationshipType::OneToOne, "user_id".to_string()),
];

let network = agent.explain_relationship_network(
    "users".to_string(),
    related,
    "workspace_123",
    &fingerprint
).await?;

println!("{}", network.explanation);
// "The users table is a central entity in the database.
//  It has one-to-many relationships with posts and comments,
//  and a one-to-one relationship with profiles.
//  This suggests users is a core domain entity that
//  content and profile data reference."
```

---

## Testing

The agent includes comprehensive tests:

```rust
#[tokio::test]
async fn test_explain_relationship() {
    let mock_response = r#"**Business Meaning**: Posts belong to users.
    **Cardinality**: This is a many-to-one relationship.
    **Lifecycle**: Deleting a user would likely cascade.
    **Confidence**: High"#;

    let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
    let agent = RelationshipInferenceAgent::new(provider);

    let result = agent.explain_relationship(...).await.unwrap();

    assert_eq!(result.cardinality, Some(RelationshipType::ManyToOne));
    assert_eq!(result.lifecycle, Some("CASCADE".to_string()));
    assert_eq!(result.confidence, 0.9);
}

#[test]
fn test_parse_implicit_relationships() {
    let content = r#"
    - `user_id` -> `users` (confidence: High, reason: Standard FK pattern)
    - `parent_id` -> `posts` (confidence: Low, reason: Self-referential)
    "#;

    let relationships = parse_implicit_relationships(content);

    assert_eq!(relationships.len(), 2);
    assert_eq!(relationships[0].column_name, "user_id");
    assert_eq!(relationships[0].confidence, 0.9);
}
```

Run tests with:

```bash
cargo test agents::relationship_agent
```

---

## File Structure

```
src-tauri/src/ai/
├── agents/
│   ├── mod.rs                    # Module exports
│   ├── schema_agent.rs           # SchemaInterpretationAgent (Phase 2.4)
│   └── relationship_agent.rs     # RelationshipInferenceAgent implementation
├── prompts/
│   └── relationship.rs           # Relationship-related prompt templates
└── mod.rs                        # AI module exports
```

---

## Dependencies

- `chrono` - Timestamp generation for cache entries
- `uuid` - Unique ID generation for explanations
- `serde` - Serialization for configuration and results
- `async-trait` - Async trait support for LLM providers

---

## Integration with Schema Introspection

The relationship agent integrates with the schema introspection engine:

```rust
// From schema introspection
let snapshot = introspection_service.capture_snapshot(&connection).await?;

// Extract relationships
for rel in &snapshot.relationships {
    let explanation = agent.explain_relationship(
        rel.from_table.clone(),
        rel.to_table.clone(),
        rel.clone(),
        None,
        None,
        workspace_id,
        &snapshot.fingerprint
    ).await?;

    // Store or display explanation
}

// Infer implicit relationships for tables without explicit FKs
for table in &snapshot.tables {
    let table_names: Vec<String> = snapshot.tables
        .iter()
        .map(|t| t.metadata.name.clone())
        .collect();

    let implicit = agent.infer_implicit_relationships(
        table.clone(),
        table_names,
        workspace_id,
        &snapshot.fingerprint
    ).await?;

    // Process inferred relationships
}
```

---

## Related Phases

- **Phase 2.1**: LLM Provider Abstraction (provides `LLMProvider` trait)
- **Phase 2.3**: Prompt Template System (provides prompt templates)
- **Phase 1.6**: Knowledge Store (provides caching infrastructure)
- **Phase 1.3**: Schema Introspection Engine (provides relationship metadata)
- **Phase 2.4**: Schema Interpretation Agent (sister agent for tables/columns)
