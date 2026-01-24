# Explanation Verbosity Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Connect the existing `explanation_verbosity` setting to the AI explanation pipeline, allowing users to control explanation detail (concise, balanced, detailed).

**Architecture:** Frontend reads verbosity from settings store and passes to Tauri commands. Backend commands accept optional verbosity parameter, resolve to `Verbosity` enum, and pass suffix to prompt templates which append verbosity-specific instructions.

**Tech Stack:** Rust 2024, Tauri 2, TypeScript, React 19, Zustand

---

## Task 1: Add Verbosity Enum to Rust AI Module

**Files:**

- Create: `src-tauri/src/ai/verbosity.rs`
- Modify: `src-tauri/src/ai/mod.rs`

**Step 1: Create the verbosity module**

Create `src-tauri/src/ai/verbosity.rs`:

```rust
use std::str::FromStr;

/// Verbosity level for AI-generated explanations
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

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_lowercase().as_str() {
            "concise" => Ok(Verbosity::Concise),
            "balanced" => Ok(Verbosity::Balanced),
            "detailed" => Ok(Verbosity::Detailed),
            _ => Err(format!(
                "Invalid verbosity: '{}'. Valid options: concise, balanced, detailed",
                s
            )),
        }
    }
}

impl Verbosity {
    /// Returns the prompt suffix for this verbosity level
    pub fn suffix(self) -> &'static str {
        match self {
            Verbosity::Concise => {
                " Keep your explanation extremely brief - 1-2 sentences maximum, covering only the essential purpose."
            }
            Verbosity::Balanced => {
                " Provide a standard explanation with 3-4 sentences covering purpose and key details."
            }
            Verbosity::Detailed => {
                " Provide a comprehensive explanation with 6-8 sentences, including purpose, usage patterns, edge cases, and examples where relevant."
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_verbosity_from_str_valid() {
        assert_eq!(Verbosity::from_str("concise"), Ok(Verbosity::Concise));
        assert_eq!(Verbosity::from_str("Concise"), Ok(Verbosity::Concise));
        assert_eq!(Verbosity::from_str("CONCISE"), Ok(Verbosity::Concise));
        assert_eq!(Verbosity::from_str("balanced"), Ok(Verbosity::Balanced));
        assert_eq!(Verbosity::from_str("detailed"), Ok(Verbosity::Detailed));
    }

    #[test]
    fn test_verbosity_from_str_invalid() {
        assert!(Verbosity::from_str("invalid").is_err());
        let err = Verbosity::from_str("invalid").unwrap_err();
        assert!(err.contains("Invalid verbosity"));
    }

    #[test]
    fn test_verbosity_suffix() {
        assert!(Verbosity::Concise.suffix().contains("1-2 sentences"));
        assert!(Verbosity::Balanced.suffix().contains("3-4 sentences"));
        assert!(Verbosity::Detailed.suffix().contains("6-8 sentences"));
    }

    #[test]
    fn test_verbosity_default() {
        assert_eq!(Verbosity::default(), Verbosity::Balanced);
    }
}
```

**Step 2: Expose the module in mod.rs**

Modify `src-tauri/src/ai/mod.rs`. Add this line:

```rust
pub mod verbosity;
```

At the top of the file with the other module declarations.

**Step 3: Run tests to verify**

```bash
cd src-tauri && cargo test verbosity --lib
```

Expected: All 4 tests pass

**Step 4: Commit**

```bash
git add src-tauri/src/ai/mod.rs src-tauri/src/ai/verbosity.rs
git commit -m "feat(ai): add Verbosity enum with suffix generation"
```

---

## Task 2: Update Table Explanation Command

**Files:**

- Modify: `src-tauri/src/commands/explanation.rs`

**Step 1: Add Verbosity import**

At the top of `src-tauri/src/commands/explanation.rs`, add:

```rust
use crate::ai::verbosity::Verbosity;
use std::str::FromStr;
```

**Step 2: Modify explain_table_command signature**

Find the `explain_table_command` function (around line 61). Add `verbosity` parameter:

```rust
#[tauri::command]
pub async fn explain_table_command(
    workspace_id: String,
    table_name: String,
    model: String,
    api_key: String,
    verbosity: Option<String>,
    state: State<'_, ConnectionManager>,
) -> Result<TableExplanation, String> {
```

**Step 3: Resolve verbosity in function body**

After the function opening, add verbosity resolution logic (before creating the agent):

```rust
    // Resolve verbosity - use setting if not provided
    let verbosity_str = match verbosity {
        Some(v) => v,
        None => {
            // Read from settings database
            let conn = state.get_connection();
            let settings = crate::database::models::settings::Settings::find(conn)
                .map_err(|e| format!("Failed to read settings: {}", e))?;
            settings.explanation_verbosity
        }
    };

    let verbosity: Verbosity = verbosity_str
        .parse()
        .unwrap_or_else(|_| Verbosity::Balanced);
```

**Step 4: Pass verbosity to agent**

Find where `SchemaInterpretationAgent::new` is called. Add `.with_verbosity(verbosity)`:

Note: First we need to add the method to the agent in Task 3, so for now just pass the verbosity value if the agent accepts it. We'll come back to wire this up after Task 3.

**Step 5: Run tests to verify**

```bash
cd src-tauri && cargo test explain_table --lib 2>&1 | head -30
```

**Step 6: Commit**

```bash
git add src-tauri/src/commands/explanation.rs
git commit -m "feat(commands): add verbosity parameter to explain_table_command"
```

---

## Task 3: Update Schema Agent for Verbosity

**Files:**

- Modify: `src-tauri/src/ai/agents/schema_agent.rs`

**Step 1: Add verbosity field to SchemaInterpretationAgent**

Add `verbosity: Verbosity` field to the struct:

```rust
pub struct SchemaInterpretationAgent {
    api_key: String,
    model: String,
    gateway_url: String,
    verbosity: Verbosity,  // NEW
}
```

**Step 2: Update constructor**

Modify `SchemaInterpretationAgent::new` to accept verbosity:

```rust
pub fn new(api_key: String, model: String, gateway_url: String, verbosity: Verbosity) -> Self {
    Self {
        api_key,
        model,
        gateway_url,
        verbosity,
    }
}
```

Also update any `default()` or other constructors to accept verbosity.

**Step 3: Pass verbosity to prompts**

Find `build_table_prompt` and similar methods. Modify the prompt construction to append the verbosity suffix.

For example, in the table prompt builder, at the end of the prompt string, add:

```rust
        let prompt = format!(
            "You are analyzing a database table...\n\n\
            Table: {}\n\
            Columns:\n{}\n\
            ...\n\n{}{}",  // NOTE: Added {} for suffix
            table_name,
            columns_str,
            base_instructions,
            self.verbosity.suffix()  // NEW
        );
```

Do the same for `build_column_prompt`.

**Step 4: Run tests**

```bash
cd src-tauri && cargo test schema_agent --lib
```

**Step 5: Commit**

```bash
git add src-tauri/src/ai/agents/schema_agent.rs
git commit -m "feat(ai): add verbosity support to SchemaInterpretationAgent"
```

---

## Task 4: Update Column Explanation Command

**Files:**

- Modify: `src-tauri/src/commands/explanation.rs`

**Step 1: Modify explain_column_command signature**

Find `explain_column_command` (around line 207). Add verbosity parameter:

```rust
#[tauri::command]
pub async fn explain_column_command(
    workspace_id: String,
    table_name: String,
    column_name: String,
    api_key: String,
    verbosity: Option<String>,
    state: State<'_, ConnectionManager>,
) -> Result<ColumnExplanation, String> {
```

**Step 2: Add verbosity resolution**

Same as Task 2 Step 3 - add the resolution logic after the function opens.

**Step 3: Pass to agent**

Update the agent instantiation to pass verbosity.

**Step 4: Test and commit**

```bash
cd src-tauri && cargo test explain_column --lib
git add src-tauri/src/commands/explanation.rs
git commit -m "feat(commands): add verbosity parameter to explain_column_command"
```

---

## Task 5: Update Relationship Explanation Command

**Files:**

- Modify: `src-tauri/src/commands/explanation.rs`
- Modify: `src-tauri/src/ai/agents/relationship_agent.rs`

**Step 1: Update relationship agent**

Add `verbosity: Verbosity` field to `RelationshipInterpretationAgent`, update constructor, and modify prompt builder to append suffix (similar to Task 3).

**Step 2: Modify explain_relationship_command**

Add `verbosity: Option<String>` parameter and resolution logic.

**Step 3: Test and commit**

```bash
cd src-tauri && cargo test explain_relationship --lib
git add src-tauri/src/ai/agents/relationship_agent.rs src-tauri/src/commands/explanation.rs
git commit -m "feat(commands): add verbosity parameter to explain_relationship_command"
```

---

## Task 6: Update Query Explanation Command

**Files:**

- Modify: `src-tauri/src/commands/explanation.rs`
- Modify: `src-tauri/src/ai/agents/query_agent.rs`

**Step 1: Update query agent**

Add `verbosity: Verbosity` field to `QueryInterpretationAgent`, update constructor, and modify prompt builder to append suffix.

**Step 2: Modify explain_query_command**

Add `verbosity: Option<String>` parameter and resolution logic.

**Step 3: Test and commit**

```bash
cd src-tauri && cargo test explain_query --lib
git add src-tauri/src/ai/agents/query_agent.rs src-tauri/src/commands/explanation.rs
git commit -m "feat(commands): add verbosity parameter to explain_query_command"
```

---

## Task 7: Update Frontend Explanation Store

**Files:**

- Modify: `src/stores/explanationStore.ts`

**Step 1: Add verbosity helper method**

Add a method to get the current verbosity setting:

```typescript
private getVerbosity(): string {
  // Read from workspace store or llm store
  // This will depend on how settings are currently accessed
  return llmStore.getState().explanationVerbosity ?? 'balanced';
}
```

**Step 2: Update explainTable action**

Modify to pass verbosity:

```typescript
  explainTable: async (workspaceId: string, tableName: string) => {
    const verbosity = get().getVerbosity();
    const explanation = await invoke<TableExplanation>('explain_table_command', {
      workspaceId,
      tableName,
      model: llmStore.getState().selectedModel,
      apiKey: llmStore.getState().apiKey,
      verbosity,  // NEW
    });
    // ... rest of method
  },
```

**Step 3: Update explainColumn action**

Same pattern - add `getVerbosity()` call and pass `verbosity` parameter.

**Step 4: Update explainRelationship action**

Same pattern.

**Step 5: Update explainQuery action**

Same pattern.

**Step 6: Test frontend builds**

```bash
pnpm run build
```

**Step 7: Commit**

```bash
git add src/stores/explanationStore.ts
git commit -m "feat(store): pass verbosity to all explanation commands"
```

---

## Task 8: End-to-End Manual Testing

**Steps to test:**

1. **Start the app in development mode:**

   ```bash
   pnpm run tauri dev
   ```

2. **Connect to a database** (use SQLite test database)

3. **Change verbosity setting:**
   - Open Settings dialog
   - Change "Explanation Verbosity" to "Concise"
   - Click "Explain Table" on a table
   - Verify explanation is brief (1-2 sentences)

4. **Test Balanced:**
   - Change to "Balanced"
   - Explain another table
   - Verify explanation is 3-4 sentences

5. **Test Detailed:**
   - Change to "Detailed"
   - Explain another table
   - Verify explanation is 6-8 sentences with examples

6. **Test all explanation types:**
   - Column explanations
   - Relationship explanations
   - Query explanations

7. **Test persistence:**
   - Change setting to "Concise"
   - Restart app
   - Verify setting is preserved and explanations are still concise

**Step 8: Commit documentation**

```bash
git add docs/plans/2025-01-24-explanation-verbosity-implementation.md
git commit -m "docs: add implementation plan for explanation verbosity"
```

---

## Task 9: Update Frontend Types

**Files:**

- Check: `src/types/` or wherever API types are defined

**Step 1: Verify command types**

Ensure the TypeScript types for Tauri commands include the new optional `verbosity` parameter.

If types are auto-generated, run:

```bash
pnpm run tauri build --debug
# Or whatever command generates types
```

**Step 2: Commit if changes needed**

---

## Summary

This plan:

1. ✅ Adds type-safe `Verbosity` enum with suffix generation
2. ✅ Updates all 4 explanation commands (table, column, relationship, query)
3. ✅ Updates all 3 AI agents with verbosity support
4. ✅ Connects frontend store to pass verbosity setting
5. ✅ Uses hybrid approach: frontend passes setting, backend can override

**Total commits: ~9 small, focused commits**
