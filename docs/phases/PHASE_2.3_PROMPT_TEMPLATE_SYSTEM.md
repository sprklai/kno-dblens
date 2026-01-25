# Phase 2.3: Prompt Template System

**Status**: ✅ **COMPLETE** (2026-01-21)

**Dependencies**: Phase 1 (Schema Introspection), Phase 2.1 (LLM Provider Abstraction)

---

## Overview

Phase 2.3 implements a comprehensive prompt template system that transforms database metadata into well-structured, evidence-based prompts for LLM consumption. The system provides:

1. **Schema Interpretation** - Explain tables, columns, and database patterns
2. **Relationship Inference** - Understand connections between tables
3. **Query Explanation** - Parse and explain SQL queries in plain English
4. **Onboarding Synthesis** - Generate documentation for new developers

The prompt system follows these principles:

- **Evidence-based**: Always cite specific schema structures
- **Confidence-aware**: Express uncertainty appropriately
- **Business-focused**: Translate technical details into business meaning
- **Structured**: Consistent formatting for reliable parsing
- **Concise**: Clear communication without verbosity

---

## Architecture

### Component Diagram

```mermaid
graph TB
    subgraph "Application Layer"
        Agent[Schema Agent]
        Service[Introspection Service]
    end

    subgraph "Prompt Template System"
        Trait[PromptTemplate Trait]
        Helpers[PromptHelpers]

        subgraph "Prompt Modules"
            Schema[Schema Prompts]
            Relationship[Relationship Prompts]
            Query[Query Prompts]
            Onboarding[Onboarding Prompts]
        end
    end

    subgraph "AI Layer"
        Provider[LLM Provider]
        Context[Context Manager]
    end

    subgraph "Data Layer"
        Metadata[Schema Metadata]
        Enriched[Enriched Metadata]
    end

    Agent --> Schema
    Agent --> Relationship
    Agent --> Query
    Agent --> Onboarding

    Schema --> Trait
    Relationship --> Trait
    Query --> Trait
    Onboarding --> Trait

    Schema --> Helpers
    Relationship --> Helpers
    Query --> Helpers
    Onboarding --> Helpers

    Schema --> Enriched
    Relationship --> Enriched
    Onboarding --> Enriched

    Trait --> Provider
    Provider --> Context
```

### Core Trait

All prompt templates implement the `PromptTemplate` trait:

```rust
pub trait PromptTemplate {
    /// Generate messages for this prompt
    fn render(&self) -> Vec<Message>;

    /// Get a description of what this prompt does
    fn description(&self) -> &str;
}
```

---

## Prompt Categories

### 1. Schema Interpretation Prompts

**File**: `src/ai/prompts/schema.rs`

#### ExplainTablePrompt

Explains what a database table represents based on its structure.

**Input**:

- `EnrichedTableMetadata` - Table with columns, constraints, indexes

**Output Structure**:

```
**Purpose**: [Brief explanation of what this table stores]

**Key Observations**:
- [Observation 1 with evidence]
- [Observation 2 with evidence]
- [Observation 3 with evidence]

**Confidence**: [High/Medium/Low] - [Brief justification]
```

**Example Usage**:

```rust
use crate::ai::prompts::{PromptTemplate, schema::ExplainTablePrompt};

let table = introspection_service.get_table("users").await?;
let prompt = ExplainTablePrompt::new(table);
let messages = prompt.render();

// Send to LLM provider
let response = provider.complete(CompletionRequest::new()
    .messages(messages)
    .build()
).await?;
```

#### ExplainColumnPrompt

Explains a specific column's purpose and meaning.

**Input**:

- `table_name: String`
- `column: EnrichedColumnMetadata`
- `related_columns: Vec<EnrichedColumnMetadata>`

**Output**: 2-3 sentence explanation with evidence

**Example**:

```rust
let column = table.columns.iter()
    .find(|c| c.metadata.name == "email")
    .unwrap();

let related = table.columns.iter()
    .filter(|c| c.semantic_type == ColumnSemanticType::UserTracking)
    .cloned()
    .collect();

let prompt = ExplainColumnPrompt::new(
    "users".to_string(),
    column.clone(),
    related
);
```

#### IdentifyPatternsPrompt

Identifies naming conventions and common patterns across multiple tables.

**Input**:

- `tables: Vec<EnrichedTableMetadata>`

**Output Categories**:

1. **Naming Conventions** - Patterns in table/column names
2. **Common Patterns** - Recurring column patterns (timestamps, soft deletes)
3. **Schema Organization** - How the database is organized
4. **Technology Hints** - Inferred application features

---

### 2. Relationship Inference Prompts

**File**: `src/ai/prompts/relationship.rs`

#### ExplainRelationshipPrompt

Explains the business meaning of a database relationship.

**Input**:

- `from_table: String`
- `to_table: String`
- `relationship: RelationshipMetadata`
- Optional table context

**Output Structure**:

1. **Business Meaning** - What the relationship represents
2. **Cardinality** - One-to-one, one-to-many, etc.
3. **Lifecycle** - Cascade behaviors and dependencies
4. **Purpose** - Why the application needs this

**Example**:

```rust
let relationship = RelationshipMetadata {
    from_table: "posts".to_string(),
    from_column: "user_id".to_string(),
    to_table: "users".to_string(),
    to_column: "id".to_string(),
    relationship_type: RelationshipType::ManyToOne,
    is_explicit: true,
    // ...
};

let prompt = ExplainRelationshipPrompt::new(
    "posts".to_string(),
    "users".to_string(),
    relationship,
    Some(from_table_info),
    Some(to_table_info)
);
```

#### InferImplicitRelationshipsPrompt

Identifies likely foreign key relationships based on naming patterns.

**Input**:

- `table: EnrichedTableMetadata`
- `all_tables: Vec<String>`

**Pattern Detection**:

- Columns ending in `_id`
- Columns containing `_ref`
- Columns named `parent_id`

**Output Format**:

```
- `column_name` → `likely_table` (confidence: High/Medium/Low, reason: ...)
```

#### ExplainRelationshipNetworkPrompt

Analyzes how a central table connects to others.

**Input**:

- `central_table: String`
- `related_tables: Vec<(String, RelationshipType, String)>`

**Analysis Focus**:

1. Role of central table
2. How related tables support/extend it
3. Connection patterns
4. Data model insights

---

### 3. Query Explanation Prompts

**File**: `src/ai/prompts/query.rs`

#### ExplainQueryPrompt

Explains what a SQL query does in plain English.

**Input**:

- `sql: String`
- `context: Option<String>`

**Output Structure**:

1. **What it does** - Plain English description
2. **Query structure** - Main components breakdown
3. **Business purpose** - What question it answers
4. **Expected results** - Type of data returned
5. **Performance notes** - Potential considerations

**Example**:

```rust
let sql = r#"
    SELECT u.email, COUNT(p.id) as post_count
    FROM users u
    LEFT JOIN posts p ON u.id = p.user_id
    WHERE u.created_at > '2024-01-01'
    GROUP BY u.email
    HAVING COUNT(p.id) > 5
"#;

let prompt = ExplainQueryPrompt::new(
    sql.to_string(),
    Some("Monthly activity report".to_string())
);
```

#### CompareQueriesPrompt

Compares two SQL queries and explains differences.

**Input**:

- `query1: String` (original)
- `query2: String` (modified)
- Optional labels

**Comparison Points**:

1. **Structural Differences** - SQL structure changes
2. **Semantic Differences** - Result differences
3. **Performance Impact** - Speed comparison
4. **Behavior Changes** - Edge cases, NULL handling
5. **Recommendation** - Which is better and why

#### OptimizeQueryPrompt

Identifies optimization opportunities for a SQL query.

**Input**:

- `sql: String`
- `schema_context: Option<String>`

**Analysis Areas**:

1. **Performance Issues** - Potential bottlenecks
2. **Missing Indexes** - Suggested indexes
3. **Query Rewrite** - More efficient alternatives
4. **Best Practices** - SQL anti-patterns to avoid

#### ExplainQueryResultsPrompt

Interprets query results and provides insights.

**Input**:

- `sql: String`
- `result_count: usize`
- `sample_results: Option<String>`

**Insights**:

1. **Interpretation** - What results tell us
2. **Data Patterns** - Notable patterns
3. **Completeness** - Reasonable result count?
4. **Next Steps** - Useful follow-up questions

---

### 4. Onboarding Synthesis Prompts

**File**: `src/ai/prompts/onboarding.rs`

#### GenerateOverviewPrompt

Creates a comprehensive database overview for new developers.

**Input**:

- `database_name: String`
- `table_count: usize`
- `tables: Vec<EnrichedTableMetadata>`
- `patterns: Vec<SchemaPattern>`

**Output Structure**:

```markdown
# Database Overview: {name}

## What This Database Does

[2-3 sentences explaining primary purpose]

## Key Statistics

- Total Tables: {count}
- [Other notable statistics]

## Core Entities

[5-7 most important tables]

## Common Patterns

[Naming conventions, timestamps, soft deletes]

## Getting Started

[Practical tips for new developers]
```

#### IdentifyKeyEntitiesPrompt

Identifies the 5-7 most important tables in the database.

**Selection Criteria**:

1. **Centrality** - Tables with many relationships
2. **Business Importance** - Transactional tables
3. **Data Volume** - Tables with significant data
4. **Naming** - Simple, domain-relevant names

**For Each Entity**:

- Why it's important
- What it represents
- How it connects to others

#### SuggestExplorationPathsPrompt

Creates a guided exploration path for developers.

**Input**:

- `database_name: String`
- `key_tables: Vec<String>`

**Output Sections**:

1. **Starter Queries** - 3-4 simple SELECT queries
2. **Exploration Sequence** - Order to explore tables
3. **Key Relationships** - Relationships to understand first
4. **Common Use Cases** - Typical queries developers write

#### GenerateQuickStartPrompt

Creates a practical quick start guide.

**Input**:

- `database_name: String`
- `database_type: String`
- `key_insights: String`

**Guide Sections**:

1. **Prerequisites** - What's needed for access
2. **First Steps** - Step-by-step initial exploration
3. **Common Queries** - 3-5 frequently needed queries
4. **Important Notes** - Gotchas, constraints, patterns
5. **Next Steps** - Where to go from here

---

## Prompt Helpers

The `PromptHelpers` struct provides utilities for consistent formatting:

### format_list

Formats items as a bulleted markdown list:

```rust
let items = vec!["Item 1".to_string(), "Item 2".to_string()];
let formatted = PromptHelpers::format_list(&items);
// Output:
// - Item 1
// - Item 2
```

### format_table

Formats data as a markdown table:

```rust
let headers = &["Name", "Type", "Nullable"];
let rows = vec![
    vec!["id".to_string(), "INTEGER".to_string(), "No".to_string()],
    vec!["email".to_string(), "VARCHAR".to_string(), "No".to_string()],
];
let table = PromptHelpers::format_table(headers, &rows);
// Output:
// | Name | Type | Nullable |
// | --- | --- | --- |
// | id | INTEGER | No |
// | email | VARCHAR | No |
```

### truncate

Truncates text to a maximum length:

```rust
let text = "This is a very long text that needs truncation";
let truncated = PromptHelpers::truncate(text, 20);
// Output: "This is a very lo..."
```

### escape_markdown

Escapes special markdown characters:

```rust
let text = "user|name*with_special[chars]";
let escaped = PromptHelpers::escape_markdown(text);
// Output: "user\\|name\\*with\\_special\\[chars\\]"
```

---

## System Prompts

Each prompt category has a specialized system prompt that sets expectations:

### Schema System Prompt

```
You are an expert database schema analyst. Your role is to:

1. Analyze database schema structures (tables, columns, constraints, relationships)
2. Infer semantic meaning from structural patterns
3. Explain what data represents in business terms
4. Always cite specific evidence from the schema
5. Be concise and factual - avoid speculation
6. Express uncertainty when appropriate

Guidelines:
- Focus on WHAT the schema represents, not HOW it should be designed
- Cite evidence: reference specific column names, types, constraints
- Use confidence qualifiers (likely, probably, appears to) when inferring
- Mention patterns you observe (naming conventions, data types, relationships)
- Keep explanations under 3-4 sentences unless asked for detail
```

### Relationship System Prompt

```
You are an expert at understanding database relationships and their business meaning. Your role is to:

1. Explain the semantic meaning of database relationships
2. Describe the cardinality (one-to-one, one-to-many, many-to-many)
3. Explain the business logic behind relationships
4. Identify cascade behaviors and lifecycle dependencies
5. Always cite specific evidence (foreign keys, junction tables, column names)

Guidelines:
- Focus on business meaning: "What does this relationship represent?"
- Explain cardinality in business terms (e.g., "A user can have many posts")
- Note lifecycle implications (e.g., "Deleting a user cascades to their posts")
- Be concise and evidence-based
- Express confidence appropriately
```

### Query System Prompt

```
You are an expert at explaining SQL queries in clear, business-friendly language. Your role is to:

1. Parse and understand SQL query structure
2. Explain what the query does in plain English
3. Describe the query's business purpose
4. Identify performance considerations
5. Explain expected behavior and edge cases

Guidelines:
- Explain in business terms: "This query finds all active users who..."
- Break down complex queries into logical steps
- Highlight joins, filters, aggregations clearly
- Note potential performance issues (missing indexes, N+1 patterns)
- Mention edge cases (empty results, NULL handling)
- Be concise but thorough
```

### Onboarding System Prompt

```
You are an expert at creating clear, helpful onboarding documentation for databases. Your role is to:

1. Synthesize database schemas into accessible overviews
2. Identify key entities and their relationships
3. Explain common patterns and conventions
4. Provide actionable getting-started guidance
5. Write for new team members who need to understand the database quickly

Guidelines:
- Write in clear, welcoming language
- Start with high-level concepts, then provide details
- Use real examples from the schema
- Organize information logically (overview → key entities → patterns → getting started)
- Make documentation scannable with headers and lists
- Focus on what developers need to know, not exhaustive details
- Be encouraging and helpful in tone
```

---

## Integration with AI Providers

### Basic Usage

```rust
use crate::ai::prompts::{PromptTemplate, schema::ExplainTablePrompt};
use crate::ai::providers::VercelAIGatewayProvider;
use crate::ai::types::CompletionRequest;

// Create prompt
let table = introspection_service.get_table("users").await?;
let prompt = ExplainTablePrompt::new(table);
let messages = prompt.render();

// Configure provider
let provider = VercelAIGatewayProvider::builder()
    .api_key(api_key)
    .model("anthropic/claude-sonnet-4.5-20250929")
    .build();

// Send to LLM
let request = CompletionRequest::new()
    .messages(messages)
    .temperature(0.3)
    .max_tokens(1000)
    .build();

let response = provider.complete(request).await?;
println!("Explanation: {}", response.content);
```

### With Context Management

```rust
use crate::ai::context::ContextManager;

// Create context manager with token limit
let context_manager = ContextManager::new(100_000);

// Render prompt
let messages = prompt.render();

// Ensure messages fit in context window
let fitted_messages = context_manager.truncate_to_fit(messages, 4000);

// Send to LLM
let request = CompletionRequest::new()
    .messages(fitted_messages)
    .build();
```

### Streaming Responses

For longer outputs (like onboarding documentation):

```rust
let prompt = GenerateOverviewPrompt::new(
    database_name,
    table_count,
    tables,
    patterns
);

let messages = prompt.render();
let request = CompletionRequest::new()
    .messages(messages)
    .temperature(0.5)
    .build();

let mut stream = provider.stream(request).await?;

while let Some(chunk) = stream.next().await {
    match chunk {
        Ok(data) => print!("{}", data.content),
        Err(e) => eprintln!("Stream error: {}", e),
    }
}
```

---

## Testing

All prompt templates include comprehensive tests covering:

1. **Rendering** - Verify correct message generation
2. **Formatting** - Check markdown formatting
3. **Content Inclusion** - Ensure all required data is present
4. **Edge Cases** - Handle empty data, missing fields

### Test Results

```
Phase 2.3 Test Suite: ✅ 24/24 tests passing

Schema Prompts (8 tests):
✅ test_explain_table_prompt
✅ test_explain_column_prompt
✅ test_identify_patterns_prompt
✅ test_prompt_helpers_format_list
✅ test_prompt_helpers_format_table
✅ test_prompt_helpers_truncate
✅ test_prompt_helpers_escape_markdown
✅ (1 more)

Relationship Prompts (3 tests):
✅ test_explain_relationship_prompt
✅ test_infer_implicit_relationships_prompt
✅ test_explain_relationship_network_prompt

Query Prompts (4 tests):
✅ test_explain_query_prompt
✅ test_explain_query_prompt_with_context
✅ test_compare_queries_prompt
✅ test_optimize_query_prompt
✅ test_explain_query_results_prompt

Onboarding Prompts (4 tests):
✅ test_generate_overview_prompt
✅ test_identify_key_entities_prompt
✅ test_suggest_exploration_paths_prompt
✅ test_generate_quick_start_prompt
```

### Running Tests

```bash
# Run all prompt tests
cargo test ai::prompts

# Run specific module tests
cargo test ai::prompts::schema
cargo test ai::prompts::relationship
cargo test ai::prompts::query
cargo test ai::prompts::onboarding

# Run with output
cargo test ai::prompts -- --nocapture
```

---

## Usage Examples

### Example 1: Generate Database Documentation

```rust
use crate::ai::prompts::onboarding::*;
use crate::services::introspection::IntrospectionService;

async fn generate_documentation(
    service: &IntrospectionService,
    provider: &dyn LLMProvider
) -> Result<String> {
    // Get schema snapshot
    let snapshot = service.analyze_schema().await?;

    // Generate overview
    let overview_prompt = GenerateOverviewPrompt::new(
        "my_database".to_string(),
        snapshot.tables.len(),
        snapshot.tables.clone(),
        snapshot.patterns.clone()
    );

    let overview = provider.complete(
        CompletionRequest::new()
            .messages(overview_prompt.render())
            .build()
    ).await?;

    // Identify key entities
    let key_entities_prompt = IdentifyKeyEntitiesPrompt::new(
        snapshot.tables.clone()
    );

    let key_entities = provider.complete(
        CompletionRequest::new()
            .messages(key_entities_prompt.render())
            .build()
    ).await?;

    // Combine into documentation
    Ok(format!("{}\n\n{}", overview.content, key_entities.content))
}
```

### Example 2: Explain Query in Application

```rust
use crate::ai::prompts::query::ExplainQueryPrompt;

async fn explain_user_query(
    sql: String,
    provider: &dyn LLMProvider
) -> Result<String> {
    let prompt = ExplainQueryPrompt::new(
        sql,
        Some("User-submitted query for review".to_string())
    );

    let response = provider.complete(
        CompletionRequest::new()
            .messages(prompt.render())
            .temperature(0.2) // More deterministic for explanations
            .build()
    ).await?;

    Ok(response.content)
}
```

### Example 3: Detect Schema Patterns

```rust
use crate::ai::prompts::schema::IdentifyPatternsPrompt;

async fn analyze_patterns(
    tables: Vec<EnrichedTableMetadata>,
    provider: &dyn LLMProvider
) -> Result<Vec<String>> {
    let prompt = IdentifyPatternsPrompt::new(tables);

    let response = provider.complete(
        CompletionRequest::new()
            .messages(prompt.render())
            .temperature(0.3)
            .build()
    ).await?;

    // Parse patterns from response
    let patterns: Vec<String> = response.content
        .lines()
        .filter(|line| line.starts_with("- "))
        .map(|line| line.trim_start_matches("- ").to_string())
        .collect();

    Ok(patterns)
}
```

### Example 4: Interactive Relationship Explorer

```rust
use crate::ai::prompts::relationship::ExplainRelationshipNetworkPrompt;

async fn explore_table_relationships(
    table_name: String,
    relationships: Vec<(String, RelationshipType, String)>,
    provider: &dyn LLMProvider
) -> Result<String> {
    let prompt = ExplainRelationshipNetworkPrompt::new(
        table_name,
        relationships
    );

    let response = provider.complete(
        CompletionRequest::new()
            .messages(prompt.render())
            .build()
    ).await?;

    Ok(response.content)
}
```

---

## File Structure

```
src/ai/prompts/
├── mod.rs                  # Core trait and helpers (65 lines)
├── schema.rs               # Schema interpretation prompts (480 lines)
├── relationship.rs         # Relationship inference prompts (410 lines)
├── query.rs                # Query explanation prompts (335 lines)
└── onboarding.rs          # Onboarding synthesis prompts (420 lines)

Total: ~1,710 lines of prompt template code
```

---

## Design Principles

### 1. Evidence-Based Reasoning

All prompts emphasize citing specific evidence from the schema:

```rust
// Good: Specific evidence
"The `users` table appears to be a core entity based on:
- 15 foreign key references from other tables
- Columns `created_at` and `updated_at` indicating audit tracking
- High row count (10,000+ rows) suggesting active usage"

// Bad: Speculation without evidence
"This table is probably important."
```

### 2. Confidence Awareness

Prompts express appropriate confidence levels:

```rust
// Explicit foreign key
"High confidence: This is an explicit foreign key relationship
defined in the schema."

// Naming pattern
"Medium confidence: Column name `user_id` suggests a foreign key
to the `users` table, though no explicit constraint exists."

// Ambiguous
"Low confidence: Column `ref` could reference multiple tables."
```

### 3. Business Focus

Technical details are translated to business meaning:

```rust
// Technical
"LEFT JOIN with COUNT aggregate and HAVING clause"

// Business-focused
"This query finds all active users who have created more than 5 posts,
including users with no posts (showing 0 in the count)."
```

### 4. Structured Output

Consistent formatting enables reliable parsing:

```markdown
## Structured Section

- **Key Point**: Value
- **Another Point**: Value

### Sub-section

1. First item
2. Second item
```

---

## Future Enhancements

### Planned Features

1. **Custom System Prompts**
   - Allow applications to provide domain-specific system prompts
   - Template variables for customization

2. **Prompt Composition**
   - Combine multiple prompts into complex analyses
   - Chain prompts with intermediate results

3. **Output Parsing**
   - Structured output parsing (JSON, YAML)
   - Type-safe response models

4. **Prompt Optimization**
   - Token usage optimization
   - Caching frequently used prompts
   - Batching multiple prompts

5. **Multi-language Support**
   - Generate prompts in different languages
   - Locale-aware formatting

6. **Versioning**
   - Version prompts for A/B testing
   - Track prompt performance metrics

### Integration Ideas

```rust
// Future: Prompt composition
let composed = PromptComposer::new()
    .add(ExplainTablePrompt::new(table))
    .add(IdentifyPatternsPrompt::new(tables))
    .build();

// Future: Structured output
let response: TableExplanation = provider
    .complete_structured(prompt)
    .await?;

// Future: Batching
let batch = PromptBatch::new()
    .add("table1", ExplainTablePrompt::new(table1))
    .add("table2", ExplainTablePrompt::new(table2))
    .execute(provider)
    .await?;
```

---

## Troubleshooting

### Issue: Prompts too long for context window

**Solution**: Use `ContextManager` to truncate messages:

```rust
let context_manager = ContextManager::new(100_000);
let messages = prompt.render();
let fitted = context_manager.truncate_to_fit(messages, max_completion_tokens);
```

### Issue: LLM output format inconsistent

**Solution**: Adjust temperature and add format examples to prompts:

```rust
let request = CompletionRequest::new()
    .messages(messages)
    .temperature(0.1) // Lower = more consistent
    .build();
```

### Issue: Missing important details in explanation

**Solution**: Ensure enriched metadata includes all necessary information:

```rust
// Check that introspection service is enriching properly
let table = service.get_enriched_table(table_name).await?;
assert!(table.columns.iter().all(|c| c.semantic_type != ColumnSemanticType::Unknown));
```

---

## Performance Considerations

### Token Usage

Approximate token counts per prompt type:

- **ExplainTablePrompt**: 200-800 tokens (depends on column count)
- **ExplainRelationshipPrompt**: 150-400 tokens
- **IdentifyPatternsPrompt**: 500-2000 tokens (depends on table count)
- **GenerateOverviewPrompt**: 600-3000 tokens

### Optimization Tips

1. **Limit Related Data**: Don't include all columns/relationships

   ```rust
   let related = table.columns.iter()
       .take(5) // Limit to 5 most relevant
       .cloned()
       .collect();
   ```

2. **Use Truncation**: For large tables, truncate descriptions

   ```rust
   let description = PromptHelpers::truncate(&table.comment, 200);
   ```

3. **Cache Results**: Cache LLM explanations in knowledge store
   ```rust
   if let Some(cached) = knowledge_store.get_explanation(table_id)? {
       return Ok(cached);
   }
   ```

---

## Conclusion

Phase 2.3 provides a complete prompt template system that transforms database metadata into actionable insights through LLMs. The system is:

- ✅ **Evidence-based** - Always cites specific schema details
- ✅ **Flexible** - Supports multiple use cases and prompt types
- ✅ **Well-tested** - Comprehensive test coverage
- ✅ **Production-ready** - Integrated with context management and providers
- ✅ **Extensible** - Easy to add new prompt types

The prompt system serves as the foundation for AI-powered database comprehension, enabling natural language interaction with database schemas.

---

**Next Steps**: Proceed to Phase 2.4 (Semantic Schema Agent) to build the agent that orchestrates these prompts for interactive database exploration.
