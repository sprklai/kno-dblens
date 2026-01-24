# Database Overview Confidence Score Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add confidence score to AI-Generated Overview panel, parsed from LLM response and displayed in header.

**Architecture:**
- Backend: Extract confidence from LLM response using existing `extract_confidence()` pattern from `schema_agent.rs`
- Frontend: Display confidence using existing `ConfidenceIndicator` component in panel header
- Data flow: LLM response → `extract_confidence()` → `OnboardingResult.confidence` → `DatabaseOverview.confidence` → React state → UI

**Tech Stack:**
- Rust: Tauri 2, serde serialization
- TypeScript: React 19, Zustand state management
- Existing: `ConfidenceIndicator` component, confidence parsing pattern

---

### Task 1: Add `confidence` field to `OnboardingResult` struct

**Files:**
- Modify: `src-tauri/src/ai/agents/onboarding_agent.rs:56-64`

**Step 1: Update the struct definition**

Find the `OnboardingResult` struct (around line 56) and add the `confidence` field:

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OnboardingResult {
    /// Generated documentation in markdown format
    pub documentation: String,
    /// Whether this result came from cache
    pub from_cache: bool,
    /// Schema fingerprint used for caching
    pub fingerprint: Option<String>,
    /// Confidence score (0.0 - 1.0)
    pub confidence: f32,
}
```

**Step 2: Update all return statements that create `OnboardingResult`**

Search for `Ok(OnboardingResult {` in the file and add `confidence: 0.8,` to each. There are multiple methods:
- `generate_overview()` (line ~140)
- `generate_database_overview()` (line ~300)
- `identify_key_entities()` (line ~370)
- `suggest_exploration_paths()` (line ~444)
- `generate_quick_start()` (line ~520)

For now, use placeholder value `0.8`. We'll update `generate_database_overview()` in Task 3.

**Step 3: Run cargo check**

Run: `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: No errors

**Step 4: Commit**

```bash
git add src-tauri/src/ai/agents/onboarding_agent.rs
git commit -m "feat: add confidence field to OnboardingResult struct"
```

---

### Task 2: Add `extract_confidence()` method to `OnboardingAgent`

**Files:**
- Modify: `src-tauri/src/ai/agents/onboarding_agent.rs`

**Step 1: Add the method inside `impl<P: LLMProvider> OnboardingAgent<P>`**

Find a good location after the `generate_full_onboarding()` method (before the `#[cfg(test)]` module, around line 640) and add:

```rust
    /// Extract confidence score from LLM response
    ///
    /// Looks for patterns like:
    /// - "**Confidence**: High"
    /// - "Confidence: Medium"
    /// - "High confidence"
    ///
    /// Returns a score between 0.0 and 1.0:
    /// - High: 0.9
    /// - Medium: 0.6
    /// - Low: 0.3
    /// - Unknown: 0.5 (default)
    fn extract_confidence(content: &str) -> f32 {
        let content_lower = content.to_lowercase();

        if content_lower.contains("confidence: high")
            || content_lower.contains("confidence**: high")
            || content_lower.contains("high confidence")
            || content_lower.contains("confidence:** high")
        {
            return 0.9;
        }

        if content_lower.contains("confidence: medium")
            || content_lower.contains("confidence**: medium")
            || content_lower.contains("medium confidence")
            || content_lower.contains("confidence:** medium")
        {
            return 0.6;
        }

        if content_lower.contains("confidence: low")
            || content_lower.contains("confidence**: low")
            || content_lower.contains("low confidence")
            || content_lower.contains("confidence:** low")
        {
            return 0.3;
        }

        0.5
    }
```

**Step 2: Run cargo check**

Run: `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: No errors

**Step 3: Commit**

```bash
git add src-tauri/src/ai/agents/onboarding_agent.rs
git commit -m "feat: add extract_confidence method to OnboardingAgent"
```

---

### Task 3: Update `generate_database_overview()` to extract confidence

**Files:**
- Modify: `src-tauri/src/ai/agents/onboarding_agent.rs:198-305`

**Step 1: Update the system prompt to request confidence**

Find the `generate_database_overview()` method (around line 198) and replace the `system_prompt` definition (line ~224-236) with:

```rust
        let system_prompt = r#"You are an expert at creating clear, concise database overviews. Your role is to:

1. Explain what the database represents and its primary purpose
2. Identify the core domain or business area
3. Describe common patterns and conventions
4. Provide high-level context for new developers

Guidelines:
- Focus on WHAT the database represents, not statistics
- Be concise (2-3 paragraphs maximum)
- Avoid mentioning table counts or row counts
- Write in clear, welcoming language
- Help developers quickly understand the database's purpose
- End with a confidence statement: "Confidence: High/Medium/Low"

Confidence levels:
- High: Table names and patterns clearly indicate the database's purpose
- Medium: Table names suggest a purpose but with some ambiguity
- Low: Table names are generic or unclear, making the purpose uncertain"#;
```

**Step 2: Update cached result return to include confidence**

Find the cached return in `generate_database_overview()` (around line 214-218) and update:

```rust
                    return Ok(OnboardingResult {
                        documentation: cached.explanation,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        confidence: cached.confidence.unwrap_or(0.5),
                    });
```

**Step 3: Update the main return to extract and include confidence**

Find the main return in `generate_database_overview()` (around line 300-304) and update:

```rust
        Ok(OnboardingResult {
            documentation: response.content,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            confidence: Self::extract_confidence(&response.content),
        })
```

**Step 4: Run cargo check**

Run: `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: No errors

**Step 5: Commit**

```bash
git add src-tauri/src/ai/agents/onboarding_agent.rs
git commit -m "feat: extract and return confidence in generate_database_overview"
```

---

### Task 4: Update `DatabaseOverview` response struct in commands

**Files:**
- Modify: `src-tauri/src/commands/onboarding.rs:89-93`

**Step 1: Add confidence field to struct**

```rust
#[derive(Debug, Serialize, Deserialize)]
pub struct DatabaseOverview {
    pub overview: String,
    pub cached: bool,
    pub confidence: f32,
}
```

**Step 2: Update command return**

Find `generate_database_overview_command()` return (around line 159-162) and update:

```rust
    Ok(DatabaseOverview {
        overview: result.documentation,
        cached: result.from_cache,
        confidence: result.confidence,
    })
```

**Step 3: Run cargo check**

Run: `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: No errors

**Step 4: Build and test**

Run: `cargo build --manifest-path src-tauri/Cargo.toml`
Expected: Successful build

**Step 5: Commit**

```bash
git add src-tauri/src/commands/onboarding.rs
git commit -m "feat: add confidence to DatabaseOverview response"
```

---

### Task 5: Update frontend `DatabaseOverview` interface

**Files:**
- Modify: `src/components/DatabaseOverviewPanel.tsx:14-17`

**Step 1: Add confidence to interface**

```typescript
interface DatabaseOverview {
  overview: string;
  from_cache: boolean;
  confidence: number;
}
```

**Step 2: Run type check**

Run: `pnpm run check`
Expected: Type errors about confidence not being used (we'll fix in next task)

**Step 3: Commit**

```bash
git add src/components/DatabaseOverviewPanel.tsx
git commit -m "feat: add confidence to DatabaseOverview interface"
```

---

### Task 6: Add confidence state and import ConfidenceIndicator

**Files:**
- Modify: `src/components/DatabaseOverviewPanel.tsx`

**Step 1: Import ConfidenceIndicator**

Add to imports (around line 9):

```typescript
import { ConfidenceIndicator } from "@/components/ConfidenceIndicator";
```

**Step 2: Add confidence state**

Add after `overview` state (around line 70):

```typescript
const [confidence, setConfidence] = useState<number | null>(null);
```

**Step 3: Update state setters in `loadOverview`**

Find where `setOverview(result.overview)` is called in `loadOverview` (around line 109) and add:

```typescript
      setOverview(result.overview);
      setConfidence(result.confidence);
```

**Step 4: Update state setters in `handleRefresh`**

Find where `setOverview(result.overview)` is called in `handleRefresh` (around line 138) and add:

```typescript
      setOverview(result.overview);
      setConfidence(result.confidence);
```

**Step 5: Run type check**

Run: `pnpm run check`
Expected: No type errors

**Step 6: Commit**

```bash
git add src/components/DatabaseOverviewPanel.tsx
git commit -m "feat: add confidence state to DatabaseOverviewPanel"
```

---

### Task 7: Add ConfidenceIndicator to panel header UI

**Files:**
- Modify: `src/components/DatabaseOverviewPanel.tsx:241-251`

**Step 1: Update header to include confidence indicator**

Find the header `div` with "AI-Generated Overview" (around line 241-251) and replace with:

```tsx
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/30">
              <Sparkles className="h-5 w-5 text-purple-600 dark:text-purple-400" />
            </div>
            <div>
              <h2 className="font-semibold">AI-Generated Overview</h2>
              <p className="text-xs text-muted-foreground">
                Understanding your database structure
              </p>
            </div>
          </div>
          {confidence !== null && (
            <ConfidenceIndicator confidence={confidence} size="sm" showLabel={false} />
          )}
        </div>
```

**Step 2: Run format check**

Run: `pnpm dlx ultracite check`
Expected: No formatting issues (auto-fix if needed)

**Step 3: Build frontend**

Run: `pnpm run build`
Expected: Successful build

**Step 4: Commit**

```bash
git add src/components/DatabaseOverviewPanel.tsx
git commit -m "feat: display confidence indicator in overview panel header"
```

---

### Task 8: Manual testing

**Files:**
- None (manual testing)

**Step 1: Run the application**

Run: `pnpm run tauri dev`

**Step 2: Test confidence display**

1. Connect to a database
2. Navigate to the workspace overview
3. Generate a new database overview
4. Verify confidence indicator appears in the header
5. Hover over indicator to see tooltip
6. Test regeneration - confidence should update

**Step 3: Test cached overview**

1. Refresh the page
2. Verify cached overview loads with confidence preserved

**Step 4: Verify color coding**

- Green (>= 0.8): High confidence
- Amber (>= 0.5): Medium confidence
- Red (< 0.5): Low confidence

**Step 5: Check LLM response includes confidence**

You can add a console.log temporarily to see the raw response and verify confidence extraction is working.

---

### Task 9: Format code and final commit

**Files:**
- All modified files

**Step 1: Run formatter**

Run: `pnpm dlx ultracite fix`

**Step 2: Run final checks**

Run: `pnpm run check` (frontend)
Run: `cargo check --manifest-path src-tauri/Cargo.toml` (backend)

**Step 3: Final commit**

```bash
git add -A
git commit -m "style: run ultracite formatter on confidence feature"
```

---

## Summary

This plan implements confidence scoring for the database overview in 9 tasks:

1. ✅ Backend struct changes
2. ✅ Confidence extraction method
3. ✅ Prompt update and extraction in generate_database_overview
4. ✅ Command response update
5. ✅ Frontend interface update
6. ✅ State management
7. ✅ UI display
8. ✅ Manual testing
9. ✅ Final polish

**Files modified:**
- `src-tauri/src/ai/agents/onboarding_agent.rs`
- `src-tauri/src/commands/onboarding.rs`
- `src/components/DatabaseOverviewPanel.tsx`
