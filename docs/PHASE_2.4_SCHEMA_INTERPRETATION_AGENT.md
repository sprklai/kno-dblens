# Phase 2.4: Schema Interpretation Agent

**Status**: ✅ **COMPLETE** (2026-01-21)

**Dependencies**: Phase 2.1 (LLM Provider Abstraction), Phase 2.3 (Prompt Template System), Phase 1.6 (Knowledge Store)

---

## Overview

Phase 2.4 implements the `SchemaInterpretationAgent`, a specialized AI agent that uses LLM providers to generate human-readable explanations of database schemas. The agent analyzes tables, columns, and database-wide patterns to help users understand their data structures.

Key capabilities:

1. **Table Explanation** - Describe what a table represents in business terms
2. **Column Explanation** - Explain individual column purposes and semantics
3. **Pattern Identification** - Detect naming conventions and structural patterns across the database
4. **Evidence-based Explanations** - Link explanations to specific schema evidence
5. **Confidence Scoring** - Quantify uncertainty in generated explanations
6. **Intelligent Caching** - Cache explanations with schema fingerprint-based invalidation

---

## Architecture

### Component Diagram

```mermaid
graph TB
    subgraph "Application Layer"
        UI[User Interface]
        Commands[Tauri Commands]
    end

    subgraph "Schema Interpretation Agent"
        Agent[SchemaInterpretationAgent]
        Config[InterpretationConfig]
        Result[InterpretationResult]
    end

    subgraph "Prompt System"
        TablePrompt[ExplainTablePrompt]
        ColumnPrompt[ExplainColumnPrompt]
        PatternPrompt[IdentifyPatternsPrompt]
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
        Metadata[EnrichedTableMetadata]
        Fingerprint[Schema Fingerprint]
    end

    UI --> Commands
    Commands --> Agent
    Agent --> Config
    Agent --> Result

    Agent --> TablePrompt
    Agent --> ColumnPrompt
    Agent --> PatternPrompt

    TablePrompt --> Provider
    ColumnPrompt --> Provider
    PatternPrompt --> Provider

    Provider --> Context

    Agent --> KnowledgeStore
    KnowledgeStore --> Cache
    Agent --> Fingerprint
```

### Multi-Stage Processing

The agent uses a multi-stage approach for generating explanations:

```mermaid
sequenceDiagram
    participant Client
    participant Agent as SchemaInterpretationAgent
    participant Cache as KnowledgeStore
    participant Prompt as PromptTemplate
    participant LLM as LLM Provider

    Client->>Agent: explain_table(table, workspace_id, fingerprint)

    Note over Agent: Stage 1: Check Cache
    Agent->>Cache: get_explanation(entity_id, fingerprint)

    alt Cache Hit
        Cache-->>Agent: cached explanation
        Agent-->>Client: InterpretationResult (from_cache: true)
    else Cache Miss
        Note over Agent: Stage 2: Generate Explanation
        Agent->>Prompt: ExplainTablePrompt::new(table)
        Prompt-->>Agent: messages
        Agent->>LLM: complete(request)
        LLM-->>Agent: response

        Note over Agent: Stage 3: Extract Metadata
        Agent->>Agent: extract_confidence(content)
        Agent->>Agent: extract_evidence(content, table)

        Note over Agent: Stage 4: Cache Result
        Agent->>Cache: save_explanation(data)

        Agent-->>Client: InterpretationResult (from_cache: false)
    end
```

---

## API Reference

### SchemaInterpretationAgent

The main agent struct that orchestrates schema interpretation.

```rust
pub struct SchemaInterpretationAgent<P: LLMProvider> {
    provider: Arc<P>,
    knowledge_store: Option<Arc<KnowledgeStore>>,
    config: SchemaInterpretationConfig,
}
```

#### Constructor Methods

```rust
// Create agent without caching
let agent = SchemaInterpretationAgent::new(provider);

// Create agent with knowledge store for caching
let agent = SchemaInterpretationAgent::with_knowledge_store(provider, knowledge_store);

// Configure the agent
let agent = agent.with_config(config);
```

#### Core Methods

##### `explain_table`

Generates an explanation for a database table.

```rust
pub async fn explain_table(
    &self,
    table: EnrichedTableMetadata,
    workspace_id: &str,
    fingerprint: &str,
) -> Result<InterpretationResult, DbError>
```

**Parameters:**

- `table` - Enriched metadata for the table to explain
- `workspace_id` - Workspace identifier for caching
- `fingerprint` - Schema fingerprint for cache invalidation

**Returns:** `InterpretationResult` containing the explanation, confidence score, and evidence.

##### `explain_column`

Generates an explanation for a specific column.

```rust
pub async fn explain_column(
    &self,
    table_name: String,
    column: EnrichedColumnMetadata,
    related_columns: Vec<EnrichedColumnMetadata>,
    workspace_id: &str,
    fingerprint: &str,
) -> Result<InterpretationResult, DbError>
```

##### `identify_patterns`

Analyzes multiple tables to identify naming conventions and structural patterns.

```rust
pub async fn identify_patterns(
    &self,
    tables: Vec<EnrichedTableMetadata>,
    workspace_id: &str,
    fingerprint: &str,
) -> Result<InterpretationResult, DbError>
```

---

## Data Types

### SchemaInterpretationConfig

Configuration for the interpretation agent.

```rust
pub struct SchemaInterpretationConfig {
    /// Model identifier (e.g., "anthropic/claude-sonnet-4.5")
    pub model: String,

    /// Temperature for LLM completions (0.0 - 1.0)
    /// Lower values produce more deterministic output
    pub temperature: f32,

    /// Maximum tokens for completions
    pub max_tokens: u32,

    /// Whether to cache explanations
    pub enable_caching: bool,
}

impl Default for SchemaInterpretationConfig {
    fn default() -> Self {
        Self {
            model: "anthropic/claude-sonnet-4.5".to_string(),
            temperature: 0.3,
            max_tokens: 2000,
            enable_caching: true,
        }
    }
}
```

### InterpretationResult

Result returned by interpretation methods.

```rust
pub struct InterpretationResult {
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
}
```

---

## Confidence Scoring

The agent extracts confidence scores from LLM responses using pattern matching:

| Pattern              | Score |
| -------------------- | ----- |
| "Confidence: High"   | 0.9   |
| "High confidence"    | 0.9   |
| "Confidence: Medium" | 0.6   |
| "Medium confidence"  | 0.6   |
| "Confidence: Low"    | 0.3   |
| "Low confidence"     | 0.3   |
| (not specified)      | 0.5   |

### Confidence Interpretation

- **High (0.9)**: Clear evidence from schema structure, naming, and patterns
- **Medium (0.6)**: Reasonable inference with some uncertainty
- **Low (0.3)**: Speculative based on limited evidence
- **Unknown (0.5)**: Default when confidence not explicitly stated

---

## Evidence Extraction

The agent automatically extracts evidence citations by matching LLM response content against actual schema elements:

```rust
fn extract_evidence(content: &str, table: &EnrichedTableMetadata) -> Vec<String> {
    let mut evidence = Vec::new();

    // Always include the table itself
    evidence.push(format!("table:{}", table.metadata.name));

    // Check for column mentions
    for col in &table.columns {
        if content.contains(&col.metadata.name) {
            evidence.push(format!("column:{}.{}", table.metadata.name, col.metadata.name));
        }
    }

    // Check for constraint and index mentions
    // ...

    evidence
}
```

Evidence format:

- `table:users` - References the users table
- `column:users.email` - References the email column in users
- `constraint:fk_posts_user_id` - References a foreign key constraint
- `index:idx_users_email` - References an index

---

## Caching Strategy

### Cache Key Structure

Explanations are cached using a compound key:

- **Workspace ID**: Isolates data between workspaces
- **Entity ID**: Uniquely identifies the schema element (e.g., `table:users`, `column:users.email`)
- **Fingerprint**: Schema fingerprint for automatic invalidation

### Cache Invalidation

When the schema changes:

1. A new fingerprint is computed
2. Cached explanations with the old fingerprint become stale
3. Queries with the new fingerprint bypass stale cache entries
4. Stale entries can be explicitly purged using `invalidate_cache()`

```rust
// Clear all cached explanations for a workspace
agent.clear_cache("workspace_id")?;

// Invalidate by specific fingerprint
agent.invalidate_cache("workspace_id", "old_fingerprint")?;
```

---

## Usage Examples

### Basic Table Explanation

```rust
use std::sync::Arc;
use crate::ai::agents::SchemaInterpretationAgent;
use crate::ai::providers::VercelAIGatewayProvider;

// Create provider
let provider = Arc::new(VercelAIGatewayProvider::new("api-key"));

// Create agent
let agent = SchemaInterpretationAgent::new(provider);

// Get table metadata
let table = /* EnrichedTableMetadata */;
let fingerprint = /* schema fingerprint */;

// Generate explanation
let result = agent.explain_table(
    table,
    "workspace_123",
    &fingerprint
).await?;

println!("Explanation: {}", result.explanation);
println!("Confidence: {}", result.confidence);
println!("Evidence: {:?}", result.evidence);
```

### With Caching

```rust
let provider = Arc::new(VercelAIGatewayProvider::new("api-key"));
let knowledge_store = Arc::new(KnowledgeStore::new(db_pool));

let agent = SchemaInterpretationAgent::with_knowledge_store(
    provider,
    knowledge_store
);

// First call - hits LLM
let result1 = agent.explain_table(table.clone(), "ws", "fp1").await?;
assert!(!result1.from_cache);

// Second call with same fingerprint - hits cache
let result2 = agent.explain_table(table.clone(), "ws", "fp1").await?;
assert!(result2.from_cache);

// Call with new fingerprint - hits LLM again
let result3 = agent.explain_table(table.clone(), "ws", "fp2").await?;
assert!(!result3.from_cache);
```

### Pattern Identification

```rust
let tables = vec![users_table, posts_table, comments_table];

let patterns = agent.identify_patterns(
    tables,
    "workspace_123",
    &fingerprint
).await?;

// Example output:
// "**Naming Conventions**: Tables use snake_case naming.
//  **Common Patterns**:
//  - All tables have an `id` primary key
//  - Timestamp columns follow `*_at` pattern
//  **Confidence**: High"
```

---

## Testing

The agent includes comprehensive tests:

```rust
#[tokio::test]
async fn test_explain_table_without_cache() {
    let mock_response = r#"**Purpose**: This table stores user account information.
    **Confidence**: High - Based on table name and structure"#;

    let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
    let agent = SchemaInterpretationAgent::new(provider);

    let result = agent.explain_table(table, "ws", "fp").await.unwrap();

    assert!(!result.from_cache);
    assert_eq!(result.confidence, 0.9);
}

#[test]
fn test_confidence_extraction() {
    assert_eq!(extract_confidence("**Confidence**: High"), 0.9);
    assert_eq!(extract_confidence("Medium confidence"), 0.6);
    assert_eq!(extract_confidence("No confidence info"), 0.5);
}

#[test]
fn test_evidence_extraction() {
    let evidence = extract_evidence("The `id` and `email` columns...", &table);

    assert!(evidence.contains(&"table:users".to_string()));
    assert!(evidence.contains(&"column:users.id".to_string()));
    assert!(evidence.contains(&"column:users.email".to_string()));
}
```

Run tests with:

```bash
cargo test agents::schema_agent
```

---

## File Structure

```
src-tauri/src/ai/
├── agents/
│   ├── mod.rs                    # Module exports
│   ├── schema_agent.rs           # SchemaInterpretationAgent implementation
│   └── relationship_agent.rs     # RelationshipInferenceAgent (Phase 2.5)
├── prompts/
│   └── schema.rs                 # Schema-related prompt templates
└── mod.rs                        # AI module exports
```

---

## Dependencies

- `chrono` - Timestamp generation for cache entries
- `uuid` - Unique ID generation for explanations
- `serde` - Serialization for configuration and results
- `async-trait` - Async trait support for LLM providers

---

## Related Phases

- **Phase 2.1**: LLM Provider Abstraction (provides `LLMProvider` trait)
- **Phase 2.3**: Prompt Template System (provides prompt templates)
- **Phase 1.6**: Knowledge Store (provides caching infrastructure)
- **Phase 2.5**: Relationship Inference Agent (sister agent for relationships)
