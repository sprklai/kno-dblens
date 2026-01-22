# Phase 2.6: Query Explanation Agent

**Status**: ✅ **COMPLETE** (2026-01-21)

## Overview

The Query Explanation Agent provides SQL query parsing, validation, explanation, and comparison capabilities using the `sqlparser-rs` library and LLM-powered semantic analysis.

## Implementation Details

### Files Created

- `src-tauri/src/ai/agents/query_agent.rs` - Complete implementation (1150 lines)

### Files Modified

- `src-tauri/src/ai/agents/mod.rs` - Added query_agent module export
- `src-tauri/Cargo.toml` - Added sqlparser dependency (already present)

### Dependencies Added

```toml
sqlparser = "0.52"
```

## Features Implemented

### 1. SQL Parsing & Analysis

The agent uses `sqlparser-rs` with SQLite dialect to parse SQL queries and extract:

- **Tables**: All tables referenced in FROM and JOIN clauses
- **Columns**: Selected columns (including wildcards and aliases)
- **Joins**: Join types (INNER, LEFT, RIGHT, FULL OUTER, CROSS) with conditions
- **Filters**: WHERE clause conditions
- **Aggregations**: GROUP BY, HAVING, and aggregate functions (COUNT, SUM, AVG, MIN, MAX)
- **Ordering**: ORDER BY clauses
- **Limits**: LIMIT clauses
- **Subqueries**: Detection of subqueries in various positions

### 2. Query Validation

**Read-Only Enforcement**: The agent validates that queries are SELECT-only by default:

- ✅ Accepts: SELECT queries (including CTEs, subqueries)
- ❌ Rejects: INSERT, UPDATE, DELETE, CREATE, ALTER, DROP

This ensures safe query analysis without risk of data modification.

### 3. Query Explanation

The `explain_query()` method:

1. **Parses** the SQL query
2. **Validates** read-only mode (if enabled)
3. **Checks cache** for existing explanations (fingerprint-based)
4. **Generates explanation** using LLM with structured prompt
5. **Extracts confidence** from LLM response
6. **Caches result** in KnowledgeStore

**Caching Strategy**:

- Cache key: SHA-256 hash of normalized SQL (first 16 chars)
- Invalidation: Based on schema fingerprint changes
- Storage: KnowledgeStore with workspace isolation

### 4. Query Comparison

The `compare_queries()` method:

1. **Parses both queries** to extract structure
2. **Computes structural diff**:
   - Tables added/removed
   - Joins changed
   - WHERE clause changed
   - GROUP BY changed
   - ORDER BY changed
3. **Generates semantic diff** using LLM
4. **Returns comparison** with both structural and semantic differences

### 5. Query Optimization Suggestions

The `suggest_optimizations()` method analyzes queries for:

- Performance bottlenecks
- Missing indexes
- Query rewrite opportunities
- SQL anti-patterns

## Configuration

```rust
pub struct QueryExplanationConfig {
    pub model: String,                  // Default: "anthropic/claude-sonnet-4.5"
    pub temperature: f32,               // Default: 0.3
    pub max_tokens: u32,                // Default: 2000
    pub enable_caching: bool,           // Default: true
    pub enforce_read_only: bool,        // Default: true
}
```

## Usage Example

```rust
use crate::ai::agents::QueryExplanationAgent;
use crate::ai::providers::VercelAIGatewayProvider;
use crate::services::knowledge_store::KnowledgeStore;

// Create agent with LLM provider and knowledge store
let provider = Arc::new(VercelAIGatewayProvider::new(api_key));
let knowledge_store = Arc::new(KnowledgeStore::new(pool));
let agent = QueryExplanationAgent::with_knowledge_store(provider, knowledge_store);

// Explain a query
let explanation = agent
    .explain_query(
        "SELECT u.name, COUNT(o.id) FROM users u LEFT JOIN orders o ON u.id = o.user_id GROUP BY u.id",
        None,
        "workspace_123",
        "fingerprint_abc"
    )
    .await?;

println!("Explanation: {}", explanation.explanation);
println!("Confidence: {}", explanation.confidence);
println!("Tables: {:?}", explanation.structure.tables);
println!("Joins: {:?}", explanation.structure.joins);

// Compare two queries
let comparison = agent
    .compare_queries(
        "SELECT * FROM users",
        "SELECT id, name FROM users WHERE active = 1",
        Some("Original".to_string()),
        Some("Optimized".to_string())
    )
    .await?;

println!("Structural diff: {:?}", comparison.structural_diff);
println!("Semantic diff: {}", comparison.explanation);
```

## Test Results

**All 17 tests passed** ✅

### Test Coverage

1. **SQL Parsing Tests** (8 tests):
   - Simple SELECT
   - SELECT with JOIN
   - SELECT with aggregation
   - SELECT with LIMIT
   - SELECT with subquery
   - Query type detection
   - Hash query consistency
   - Structural diff computation

2. **Validation Tests** (4 tests):
   - Accept SELECT queries
   - Reject INSERT queries
   - Reject UPDATE queries
   - Reject DELETE queries

3. **Agent Tests** (3 tests):
   - Explain query with LLM
   - Compare queries
   - Suggest optimizations

4. **Configuration Tests** (2 tests):
   - Default configuration
   - Confidence extraction

## API Compatibility Notes

### sqlparser-rs v0.52 Changes

The implementation handles API changes in sqlparser-rs v0.52:

1. **ORDER BY**: Changed from `Vec<OrderByExpr>` to `Option<OrderBy>`

   ```rust
   let has_order_by = query.order_by.as_ref().map_or(false, |o| !o.exprs.is_empty());
   ```

2. **GROUP BY**: Changed to `GroupByExpr` enum
   ```rust
   has_group_by = match &select.group_by {
       GroupByExpr::Expressions(exprs, _) => !exprs.is_empty(),
       GroupByExpr::All(_) => true,
   };
   ```

## Integration Points

### LLM Provider (Phase 2.1/2.2)

- Uses `LLMProvider` trait for completions
- Supports any provider (Vercel AI Gateway, etc.)
- Configurable model, temperature, max_tokens

### Prompt Templates (Phase 2.3)

- `ExplainQueryPrompt` - Query explanation
- `CompareQueriesPrompt` - Query comparison
- `OptimizeQueryPrompt` - Optimization suggestions

### Knowledge Store (Phase 1.6)

- Caches explanations with fingerprint-based invalidation
- Workspace-isolated storage
- Confidence scoring

## Performance Characteristics

- **Parsing**: Fast (< 1ms for typical queries)
- **Explanation**: Depends on LLM latency (~1-3s)
- **Caching**: Eliminates LLM calls for repeated queries
- **Memory**: Minimal (parsed AST is temporary)

## Security

- **Read-only enforcement**: Prevents data modification
- **SQL injection**: Parser validates syntax
- **Workspace isolation**: Cached explanations are workspace-scoped

## Future Enhancements

Potential improvements for future phases:

1. **Query plan analysis**: Integrate with EXPLAIN output
2. **Index recommendations**: Analyze query patterns for index suggestions
3. **Performance metrics**: Track query execution time
4. **Multi-dialect support**: PostgreSQL, MySQL dialects
5. **Query rewriting**: Automatic query optimization

## Documentation

See also:

- [Phase 2.1: LLM Provider Abstraction](PHASE_2.1_LLM_PROVIDER_ABSTRACTION.md)
- [Phase 2.2: Vercel AI Gateway Provider](PHASE_2.2_VERCEL_AI_GATEWAY_PROVIDER.md)
- [Phase 2.3: Prompt Template System](PHASE_2.3_PROMPT_TEMPLATE_SYSTEM.md)
- [Phase 1.6: Knowledge Store](PHASE_1.6_KNOWLEDGE_STORE.md)
