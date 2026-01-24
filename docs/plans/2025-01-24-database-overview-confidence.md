# Database Overview Confidence Score

## Overview

Add a confidence score to the AI-Generated Overview panel, providing users with transparency about how certain the AI is about its database understanding.

## Requirements

- **Confidence Source**: Parse from LLM response (reuse existing pattern from `schema_agent.rs`)
- **UI Placement**: In panel header (using existing `ConfidenceIndicator` component)
- **LLM Prompt**: Modify prompt to instruct model to include confidence statements

## Changes Required

### 1. Backend - `src-tauri/src/ai/agents/onboarding_agent.rs`

#### Update `OnboardingResult` struct (line ~56)

Add confidence field:

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OnboardingResult {
    pub documentation: String,
    pub from_cache: bool,
    pub fingerprint: Option<String>,
    pub confidence: f32,  // NEW
}
```

#### Add `extract_confidence()` method

Add to `impl<P: LLMProvider> OnboardingAgent<P>`:

```rust
/// Extract confidence score from LLM response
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

#### Update `generate_database_overview()` method (line ~198)

1. Modify the system prompt to include confidence instructions:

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

2. Extract and return confidence:

```rust
Ok(OnboardingResult {
    documentation: response.content,
    from_cache: false,
    fingerprint: Some(fingerprint.to_string()),
    confidence: Self::extract_confidence(&response.content),
})
```

3. Update cached result return (line ~214):

```rust
return Ok(OnboardingResult {
    documentation: cached.explanation,
    from_cache: true,
    fingerprint: Some(fingerprint.to_string()),
    confidence: cached.confidence.unwrap_or(0.5),  // NEW
});
```

### 2. Backend - `src-tauri/src/commands/onboarding.rs`

#### Update `DatabaseOverview` struct (line ~89)

```rust
#[derive(Debug, Serialize, Deserialize)]
pub struct DatabaseOverview {
    pub overview: String,
    pub cached: bool,
    pub confidence: f32,  // NEW
}
```

#### Update `generate_database_overview_command()` return (line ~159)

```rust
Ok(DatabaseOverview {
    overview: result.documentation,
    cached: result.from_cache,
    confidence: result.confidence,  // NEW
})
```

### 3. Frontend - `src/components/DatabaseOverviewPanel.tsx`

#### Update `DatabaseOverview` interface (line ~14)

```typescript
interface DatabaseOverview {
  overview: string;
  from_cache: boolean;
  confidence: number; // NEW
}
```

#### Add confidence state

```typescript
const [confidence, setConfidence] = useState<number | null>(null);
```

#### Import ConfidenceIndicator

```typescript
import { ConfidenceIndicator } from "@/components/ConfidenceIndicator";
```

#### Update state setters in `loadOverview` and `handleRefresh`

Change:

```typescript
setOverview(result.overview);
```

To:

```typescript
setOverview(result.overview);
setConfidence(result.confidence);
```

#### Add confidence indicator to panel header (line ~241)

Update the header to include confidence indicator:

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

## Confidence Scoring

| Level   | Score | Description                                                      |
| ------- | ----- | ---------------------------------------------------------------- |
| High    | 0.9   | Table names and patterns clearly indicate the database's purpose |
| Medium  | 0.6   | Table names suggest a purpose but with some ambiguity            |
| Low     | 0.3   | Table names are generic or unclear                               |
| Unknown | 0.5   | Default when no confidence statement found                       |

## Testing

1. Generate a new database overview and verify confidence is displayed
2. Test with cached overview - confidence should be preserved
3. Test regeneration - new confidence should be computed
4. Verify color coding: green (high), amber (medium), red (low)
