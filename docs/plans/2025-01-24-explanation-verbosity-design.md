# Explanation Verbosity Feature Design

**Date**: 2025-01-24
**Status**: Designed, ready for implementation

## Overview

Connect the existing `explanation_verbosity` setting (currently in UI/database only) to the actual AI explanation pipeline, allowing users to control the detail level of AI-generated explanations.

**Current State**: Verbosity setting exists in UI and database but has no effect on AI explanations.

## Architecture

```
User Request (e.g., "Explain Table")
        ↓
Frontend reads verbosity setting (defaults from DB)
        ↓
Optional override via UI (future enhancement)
        ↓
Tauri Command: explain_table_command(workspace_id, table_name, verbosity?, ...)
        ↓
AI Agent receives verbosity parameter
        ↓
Prompt Builder appends verbosity-specific suffix
        ↓
LLM generates explanation with appropriate detail level
```

## Key Design Decisions

### 1. Hybrid Verbosity Retrieval

- Frontend reads the default setting from the store (which gets it from the database)
- Tauri commands accept an optional `verbosity` parameter
- If not provided, commands fall back to reading from settings
- Allows future UI to override the default per-request

### 2. Suffix-Based Prompt Modifiers

Each prompt template remains unchanged. A verbosity suffix is appended at the end:

| Verbosity    | Suffix                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Concise**  | "Keep your explanation extremely brief - 1-2 sentences maximum, covering only the essential purpose."                                 |
| **Balanced** | "Provide a standard explanation with 3-4 sentences covering purpose and key details."                                                 |
| **Detailed** | "Provide a comprehensive explanation with 6-8 sentences, including purpose, usage patterns, edge cases, and examples where relevant." |

### 3. All Explanation Types

Table, column, relationship, and query explanations all get the same verbosity treatment for consistency.

## Data Flow

### Frontend Changes

**`explanationStore.ts`**

- Add a helper method `getVerbosity()` that reads from the settings store
- Modify all explanation action methods (`explainTable`, `explainColumn`, etc.) to:
  - Read the verbosity setting
  - Pass it as a parameter to the Tauri command

**Settings Integration**

- The existing `workspaceStore` has access to settings
- `explanationStore` will read verbosity from `workspaceStore` or a shared `llmStore`

### Backend Changes

**1. Tauri Commands (`src-tauri/src/commands/explanation.rs`)**

- Add optional `verbosity: Option<String>` parameter to all commands:
  ```rust
  pub async fn explain_table_command(
      workspace_id: String,
      table_name: String,
      model: String,
      api_key: String,
      verbosity: Option<String>,  // NEW
      ...
  ) -> Result<TableExplanation, String>
  ```
- Resolve verbosity: if `None`, read from settings database
- Pass resolved verbosity to the AI agent

**2. AI Agents (`src-tauri/src/ai/agents/*.rs`)**

- Add `verbosity: String` field to agent configuration
- Pass verbosity to prompt builder methods

**3. Prompt Templates (`src-tauri/src/ai/prompts/*.rs`)**

- Create a helper function `get_verbosity_suffix(verbosity: &str) -> &'static str`
- Append the suffix to all prompts before sending to LLM

## Error Handling

| Scenario                | Handling                                                   |
| ----------------------- | ---------------------------------------------------------- |
| Invalid verbosity value | Default to `"balanced"`, log warning                       |
| Missing setting in DB   | Default to `"balanced"`                                    |
| Old frontend (no param) | `Option<String>` ensures backward compatibility            |
| Detailed prompt length  | Suffix limits to 6-8 sentences, streaming handles response |

## Rust Type Safety

Add a `Verbosity` enum for type-safe handling:

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Verbosity {
    Concise,
    Balanced,
    Detailed,
}

impl Default for Verbosity {
    fn default() -> Self {
        Verbosity::Balanced
    }
}

impl FromStr for Verbosity {
    type Err = String;
    // Parse "concise", "balanced", "detailed" -> Verbosity
    // Error on invalid values
}

impl Verbosity {
    pub fn suffix(self) -> &'static str {
        match self {
            Verbosity::Concise => "Keep your explanation extremely brief - 1-2 sentences maximum, covering only the essential purpose.",
            Verbosity::Balanced => "Provide a standard explanation with 3-4 sentences covering purpose and key details.",
            Verbosity::Detailed => "Provide a comprehensive explanation with 6-8 sentences, including purpose, usage patterns, edge cases, and examples where relevant.",
        }
    }
}
```

## Files to Modify

### Frontend

- `src/stores/explanationStore.ts` - Add verbosity to all methods
- `src/stores/workspaceStore.ts` - Ensure verbosity is accessible

### Backend

- `src-tauri/src/commands/explanation.rs` - Add verbosity parameter to all commands
- `src-tauri/src/ai/mod.rs` - Add Verbosity enum
- `src-tauri/src/ai/prompts/schema.rs` - Apply suffix to table/column prompts
- `src-tauri/src/ai/prompts/query.rs` - Apply suffix to query prompts
- `src-tauri/src/ai/prompts/relationship.rs` - Apply suffix to relationship prompts
- `src-tauri/src/ai/agents/schema_agent.rs` - Pass verbosity through
- `src-tauri/src/ai/agents/query_agent.rs` - Pass verbosity through
- `src-tauri/src/ai/agents/relationship_agent.rs` - Pass verbosity through

## Testing

**Unit Tests (Rust)**

- Test `Verbosity` enum parsing with valid and invalid inputs
- Test `Verbosity::suffix()` returns correct strings
- Test fallback logic when verbosity is `None`

**Integration Tests**

- Test each explanation command with all three verbosity levels
- Verify prompts are constructed correctly with suffixes
- Test invalid verbosity falls back to `Balanced`

**Manual Testing**

- Change setting in UI → verify explanations reflect new verbosity
- Test each explanation type (table, column, relationship, query)
- Verify database persistence after app restart
