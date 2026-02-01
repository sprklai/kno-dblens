# AI Skill System

The Skill System provides a modular, composable approach to AI-powered database analysis. Skills are specialized AI capabilities that can be enabled/disabled per workspace, composed together, and extended with custom prompts.

## Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     SKILL ENGINE                            │
│  Loader → Selector → Composer → Executor                    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   APPLICATION ADAPTER                       │
│  Provides: database context, tools, output mapping          │
└─────────────────────────────────────────────────────────────┘
```

### Key Concepts

| Concept | Description |
|---------|-------------|
| **Skill** | A specialized AI capability defined as markdown + YAML frontmatter |
| **Skill Engine** | Orchestrates skill selection, composition, and execution |
| **Application Adapter** | Provides database-specific context and tools to skills |
| **Skill Registry** | Central index of all available skills |
| **Skill Settings** | Per-workspace configuration for enabling/disabling skills |

## Available Skills

### Understanding Category

| Skill ID | Name | Description | Default |
|----------|------|-------------|---------|
| `schema-explainer` | Schema Explainer | Explains database tables, columns, and their purposes | Enabled |
| `relationship-mapper` | Relationship Mapper | Maps and explains database relationships | Enabled |
| `query-explainer` | Query Explainer | Explains SQL queries in plain language | Enabled |
| `query-comparer` | Query Comparer | Compares two SQL queries structurally and semantically | Enabled |
| `collection-explainer` | Collection Explainer | Explains MongoDB collections and document structure | Enabled |

### Performance Category

| Skill ID | Name | Description | Default |
|----------|------|-------------|---------|
| `query-optimizer` | Query Optimizer | Analyzes queries and suggests performance improvements | Enabled |

### Security Category

| Skill ID | Name | Description | Default |
|----------|------|-------------|---------|
| `security-audit` | Security Audit | Identifies potential security issues in schema design | Enabled |

### Documentation Category

| Skill ID | Name | Description | Default |
|----------|------|-------------|---------|
| `onboarding-generator` | Onboarding Generator | Creates comprehensive onboarding documentation | Enabled |

## Usage

### Frontend Integration

#### Loading Skills

```typescript
import { useSkillStore } from "@/stores/skillStore";

function SkillsPanel() {
  const { loadSkills, loadSettings, skillsByCategory, isLoading } = useSkillStore();

  useEffect(() => {
    loadSkills();
    loadSettings(workspaceId);
  }, [workspaceId]);

  return (
    <div>
      {Object.entries(skillsByCategory).map(([category, skills]) => (
        <div key={category}>
          <h3>{category}</h3>
          {skills.map(skill => (
            <SkillCard key={skill.id} skill={skill} />
          ))}
        </div>
      ))}
    </div>
  );
}
```

#### Toggling Skills

```typescript
import { useSkillStore } from "@/stores/skillStore";

function SkillToggle({ skillId }: { skillId: string }) {
  const { toggleSkill, settings } = useSkillStore();
  const isEnabled = settings?.enabledSkills.includes(skillId) ?? false;

  return (
    <Switch
      checked={isEnabled}
      onCheckedChange={(checked) => toggleSkill(skillId, checked)}
    />
  );
}
```

#### Executing Skills

```typescript
import { executeWithSkills, executeSkill } from "@/lib/tauri/skills";

// Automatic skill selection based on request
const result = await executeWithSkills(
  workspaceId,
  "Explain the users table",
  providerId,
  apiKey,
  { entityType: "table", taskHint: "explain" }
);

// Execute a specific skill
const result = await executeSkill(
  workspaceId,
  "query-optimizer",
  "SELECT * FROM users WHERE status = 'active'",
  providerId,
  apiKey
);
```

#### Getting Skill Suggestions

```typescript
import { suggestSkills } from "@/lib/tauri/skills";

// Get skill suggestions for a user request
const suggestions = await suggestSkills(
  workspaceId,
  "How can I optimize this query?",
  "postgresql"
);

// suggestions = [
//   { skillId: "query-optimizer", skillName: "Query Optimizer", relevanceScore: 0.8, ... },
//   { skillId: "security-audit", skillName: "Security Audit", relevanceScore: 0.2, ... }
// ]
```

### Backend Integration

#### Using the Skill Engine

```rust
use crate::skills::{get_or_init_registry, SkillEngine, SelectionContext};
use crate::adapters::KnoAdapter;

// Get the shared registry
let registry = get_or_init_registry().await;

// Create adapter with context
let adapter = Arc::new(
    KnoAdapter::new(connection_manager, workspace_id)
        .with_database_type("postgresql")
        .with_query("SELECT * FROM users")
);

// Create engine
let engine = SkillEngine::new(adapter, registry);

// Build selection context
let context = SelectionContext {
    request: "Explain this query".to_string(),
    database_type: Some("postgresql".to_string()),
    entity_type: Some("query".to_string()),
    task_hint: Some("explain".to_string()),
    available_context: vec!["query".into(), "schema".into()],
    enabled_skills: settings.enabled_skills,
};

// Execute with automatic skill selection
let output = engine.execute(&request, context, llm_provider).await?;
```

## Skill Definition Format

Skills are defined as markdown files with YAML frontmatter:

```markdown
---
id: my-custom-skill
version: 1.0.0
name: My Custom Skill
description: A brief description of what this skill does

feature:
  category: understanding
  default_enabled: true

requires:
  context: [schema, database_type]
  tools: [introspect_schema, get_sample_data]

triggers:
  task_types: [explain, understand, describe]
  entity_types: [table, column]

compose:
  compatible_with: [schema-explainer]
  conflicts_with: []
  priority: 90
  mode: merge
  prompt_position: append
---

# Skill Prompt Content

You are an expert at [specific task]. Your goal is to...

## Your Approach

1. First, analyze...
2. Then, identify...
3. Finally, provide...

## Output Format

Provide your analysis in this structure:
- Summary
- Details
- Recommendations
```

### Frontmatter Fields

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Unique identifier (kebab-case) |
| `version` | string | Semantic version |
| `name` | string | Display name |
| `description` | string | Brief description |
| `feature.category` | string | Category for grouping (understanding, performance, security, documentation) |
| `feature.default_enabled` | boolean | Whether enabled by default |
| `requires.context` | string[] | Required context keys (schema, query, table, etc.) |
| `requires.tools` | string[] | Required tools (introspect_schema, get_sample_data, etc.) |
| `triggers.task_types` | string[] | Task keywords that trigger this skill |
| `triggers.entity_types` | string[] | Entity types this skill handles |
| `compose.compatible_with` | string[] | Skills that can be composed with this one |
| `compose.conflicts_with` | string[] | Skills that cannot be used together |
| `compose.priority` | number | Execution priority (higher = first) |
| `compose.mode` | string | Composition mode (merge, chain, parallel) |
| `compose.prompt_position` | string | Where to place prompt (prepend, append, replace) |

## Available Context Keys

The KnoAdapter provides these context keys to skills:

| Key | Type | Description |
|-----|------|-------------|
| `database_type` | string | Database engine (postgresql, mysql, sqlite, mongodb) |
| `schema` | object | Full schema metadata (tables, relationships) |
| `query` | string | SQL query being analyzed |
| `table` | object | Current table metadata (columns, indexes, relationships) |
| `collection` | object | MongoDB collection metadata (fields, samples) |
| `workspace_id` | string | Current workspace identifier |

## Available Tools

Skills can use these tools via the adapter:

| Tool | Description | Parameters |
|------|-------------|------------|
| `introspect_schema` | Get full database schema metadata | None |
| `execute_query` | Execute a SQL query | `query`, `limit` |
| `explain_query` | Get query execution plan | `query` |
| `get_sample_data` | Fetch sample rows from a table | `table`, `limit` |
| `get_table_stats` | Get table statistics | `table` |
| `parse_query` | Parse SQL and return structure | `query` |
| `get_collection_info` | Get MongoDB collection metadata | `collection` |
| `get_sample_documents` | Fetch sample documents | `collection`, `limit` |

## Skill Composition

Skills can be composed in three modes:

### Merge Mode

Prompts are combined into a single LLM call:

```yaml
compose:
  mode: merge
  prompt_position: append  # or prepend, replace
```

### Chain Mode

Skills execute sequentially, passing output forward:

```yaml
compose:
  mode: chain
```

### Parallel Mode

Skills execute concurrently, results are aggregated:

```yaml
compose:
  mode: parallel
```

## Settings Management

### Per-Workspace Settings

Each workspace maintains its own skill configuration:

```typescript
interface SkillSettings {
  enabledSkills: string[];           // List of enabled skill IDs
  skillConfigs: Record<string, {     // Per-skill overrides
    enabled: boolean;
    priorityOverride?: number;
  }>;
  autoSelect: boolean;               // Use LLM for skill selection
}
```

### Settings UI

Navigate to **Settings > Skills** to:

- View all available skills grouped by category
- Enable/disable individual skills
- Toggle auto-select mode (LLM-based skill selection)
- See skill details (description, triggers, requirements)

## Skill Sources

Skills can come from three sources:

| Source | Description | Location |
|--------|-------------|----------|
| **Embedded** | Compiled into the binary | `src-tauri/src/skills_embedded/` |
| **Local** | User-added skills | `~/.config/kno/skills/` |
| **Remote** | Community skills (future) | Remote registry URL |

## API Reference

### Tauri Commands

| Command | Description |
|---------|-------------|
| `list_available_skills_command` | List all available skills |
| `get_skill_details_command` | Get full skill definition |
| `get_skill_settings_command` | Get workspace skill settings |
| `set_skill_enabled_command` | Enable/disable a skill |
| `update_skill_config_command` | Update skill configuration |
| `initialize_skill_defaults_command` | Initialize default settings |
| `execute_with_skills_command` | Execute with automatic skill selection |
| `execute_skill_command` | Execute a specific skill |
| `reload_skills_command` | Reload skills from all sources |
| `list_skills_by_category_command` | List skills grouped by category |
| `set_skill_auto_select_command` | Toggle auto-select mode |
| `suggest_skills_command` | Get skill suggestions for a request |

### TypeScript Types

```typescript
interface SkillInfo {
  id: string;
  name: string;
  description: string;
  category: string;
  defaultEnabled: boolean;
  source: "Embedded" | "Local" | "Remote";
}

interface SkillDefinition {
  id: string;
  version: string;
  name: string;
  description: string;
  feature: FeatureConfig;
  requires: SkillRequirements;
  triggers: SkillTriggers;
  compose: ComposeConfig;
  promptContent: string;
}

interface SkillOutput {
  skillId: string;
  content: string;
  structuredData?: unknown;
  toolCallsMade: ToolCallRecord[];
  fromCache: boolean;
}

interface SkillSuggestion {
  skillId: string;
  skillName: string;
  description: string;
  relevanceScore: number;
  matchedTriggers: string[];
}
```

## Testing

### Backend Tests

```bash
cd src-tauri
cargo test --lib skills::
```

Test coverage includes:

- Skill parsing and loading (2 tests)
- Skill selection and matching (1 test)
- Skill composition (4 tests)
- Skill execution (2 tests)
- Registry initialization (1 test)
- Settings management (2 tests)
- State management (1 test)
- Type serialization (2 tests)
- Module exports (1 test)

### Frontend Tests

```bash
pnpm run test
```

## Future Enhancements

- **Remote Skill Registry**: Download community skills from a central registry
- **Local Skill Editor**: UI for creating and editing local skills
- **Skill Versioning**: Version management and updates
- **Skill Analytics**: Track skill usage and effectiveness
- **Skill Marketplace**: Share and discover community skills
