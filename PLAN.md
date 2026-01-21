# Database Comprehension Tool Implementation Plan

> [!NOTE]
> **Application Name**: TBD - "DBLens" was used as a placeholder. Final name to be decided.

## Executive Summary

This is a local-first desktop application that helps users understand, explain, and onboard onto databases quickly using AI. Built on Tauri 2, it provides a database comprehension and onboarding layer focused on **describing and explaining what exists**, not prescribing how data should be modeled.

**Target Users**: Developers, analysts, consultants, and new team members who need to understand a database within the first 30-90 minutes.

**Core Value**: Explain what tables represent, what columns mean, how entities relate, and how queries behave.

**MVP Scope**: SQLite database support with cloud-first AI via Vercel AI Gateway. PostgreSQL and MySQL support deferred to post-MVP.

---

## Product Philosophy

### What This Tool IS
- A **descriptive comprehension layer** that explains database schemas
- An **onboarding accelerator** for new team members
- A **knowledge extraction tool** that infers semantic meaning from structure
- A **local-first, privacy-focused** desktop application

### What This Tool is NOT
- NOT a semantic layer or metrics engine
- NOT a SQL executor or query generator
- NOT a BI tool or dashboard builder
- NOT a schema governance enforcer
- NOT a database client or admin tool

---

## System Architecture

### High-Level Component Diagram

```mermaid
graph TB
    subgraph "Frontend (React + TypeScript)"
        UI[UI Components]
        Store[Zustand State]
        Router[TanStack Router]
    end
    
    subgraph "IPC Layer (Tauri)"
        Commands[Tauri Commands]
    end
    
    subgraph "Backend (Rust)"
        subgraph "Database Layer"
            DBAbstraction[Database Provider Abstraction]
            SQ[SQLite Provider - MVP]
            PG[PostgreSQL Provider - Future]
            MY[MySQL Provider - Future]
        end
        
        subgraph "Schema Intelligence"
            Introspection[Schema Introspection Engine]
            Fingerprint[Schema Fingerprinting]
            Diff[Change Detection]
            Cache[Schema Cache]
        end
        
        subgraph "AI Integration"
            LLMAbstraction[LLM Provider Abstraction]
            Vercel[Vercel AI Gateway - MVP]
            Local[Local LLM - Future]
        end
        
        subgraph "Reasoning Agents"
            SchemaAgent[Schema Interpretation Agent]
            RelAgent[Relationship Inference Agent]
            QueryAgent[Query Explanation Agent]
            OnboardAgent[Onboarding Synthesis Agent]
        end
        
        subgraph "Storage"
            Workspace[Workspace Manager]
            Knowledge[Knowledge Store]
            Credentials[Secure Credential Store]
        end
    end
    
    UI --> Commands
    Commands --> DBAbstraction
    Commands --> Introspection
    Commands --> LLMAbstraction
    DBAbstraction --> SQ
    Introspection --> Cache
    Introspection --> Fingerprint
    Introspection --> Diff
    LLMAbstraction --> Vercel
    LLMAbstraction --> SchemaAgent
    LLMAbstraction --> RelAgent
    LLMAbstraction --> QueryAgent
    LLMAbstraction --> OnboardAgent
    SchemaAgent --> Knowledge
    Workspace --> Knowledge
    Workspace --> Credentials
```

---

## Core Components

### 1. Database Provider Abstraction

**Purpose**: Unified interface for connecting to and introspecting different relational databases.

**Key Responsibilities**:
- Connection lifecycle management (connect, disconnect, test)
- Schema introspection (tables, columns, constraints, indexes, relationships)
- Lightweight statistics gathering (row counts, nullability, cardinality)
- Read-only validation and permission detection
- Provider-specific feature handling

**MVP Database Support**:
- SQLite (via existing Diesel setup)

**Future Database Support** (post-MVP):
- PostgreSQL (via `tokio-postgres`)
- MySQL (via `mysql_async`)

**Interface Design**:
```rust
pub trait DatabaseProvider: Send + Sync {
    // Connection lifecycle
    fn connect(&mut self, config: ConnectionConfig) -> Result<()>;
    fn disconnect(&mut self) -> Result<()>;
    fn test_connection(&self) -> Result<bool>;
    fn is_read_only(&self) -> Result<bool>;
    
    // Schema introspection
    fn get_tables(&self) -> Result<Vec<TableMetadata>>;
    fn get_columns(&self, table: &str) -> Result<Vec<ColumnMetadata>>;
    fn get_constraints(&self, table: &str) -> Result<Vec<ConstraintMetadata>>;
    fn get_indexes(&self, table: &str) -> Result<Vec<IndexMetadata>>;
    fn get_relationships(&self) -> Result<Vec<RelationshipMetadata>>;
    
    // Lightweight statistics
    fn get_table_stats(&self, table: &str) -> Result<TableStats>;
    fn get_column_stats(&self, table: &str, column: &str) -> Result<ColumnStats>;
    
    // Provider metadata
    fn provider_type(&self) -> DatabaseType;
    fn version(&self) -> Result<String>;
}
```

---

### 2. Schema Introspection Engine

**Purpose**: Analyze database schemas to produce human-understandable semantic representations.

**Key Responsibilities**:
- Extract metadata (tables, columns, constraints, relationships)
- Infer table roles (transactional, configuration, audit, historical, junction)
- Infer column semantics (identifiers, timestamps, flags, soft deletes, states)
- Detect naming conventions and patterns
- Infer implicit relationships (beyond explicit foreign keys)
- Generate schema fingerprints for change detection
- Detect and explain schema changes over time

**Inference Examples**:
- Table with `created_at`, `updated_at` → likely transactional
- Table with two FK columns only → likely junction table
- Column named `deleted_at` → soft delete pattern
- Column named `status` with limited distinct values → enum/state
- Column named `user_id` → likely FK to `users.id` (even without constraint)

---

### 3. LLM Provider Abstraction

**Purpose**: Treat language models as interchangeable providers for explanation generation.

**Key Responsibilities**:
- Abstract differences in prompt format, context limits, streaming
- Manage context windows and token limits
- Handle streaming responses
- Implement fallback and retry logic
- Support Vercel AI Gateway unified API

**MVP Provider**:
- **Vercel AI Gateway** - Unified API to access hundreds of models (OpenAI, Anthropic, xAI, etc.)
  - Single endpoint: `https://ai-gateway.vercel.sh/v1`
  - Automatic failovers and retries
  - Spend monitoring and budgets
  - Bring Your Own Key (BYOK) support
  - OpenAI-compatible API format

**Future Providers** (post-MVP):
- Local LLM (via `llama.cpp` / `llama-cpp-rs`)
- Direct provider integrations (if needed)

**Interface Design**:
```rust
#[async_trait]
pub trait LLMProvider: Send + Sync {
    async fn complete(&self, request: CompletionRequest) -> Result<CompletionResponse>;
    async fn stream(&self, request: CompletionRequest) -> Result<impl Stream<Item = String>>;
    fn context_limit(&self) -> usize;
    fn supports_tools(&self) -> bool;
}
```

---

### 4. Reasoning Agents (Task-Scoped)

**Purpose**: Multi-stage reasoning components that generate explanations grounded in schema evidence.

**Design Principles**:
- Task-scoped (not autonomous)
- Deterministic and reproducible
- Evidence-based (always cite schema elements)
- Uncertainty-aware (explicit confidence scores)
- Non-prescriptive (describe, don't recommend)

**Agent Types**:

#### Schema Interpretation Agent
- Explains table purpose and role
- Explains column meaning and constraints
- Identifies patterns and conventions
- Links explanations to schema evidence

#### Relationship Inference Agent
- Explains explicit foreign key relationships
- Infers implicit relationships from naming
- Describes cardinality and lifecycle
- Explains business meaning of relationships

#### Query Explanation Agent
- Parses SQL queries (read-only validation)
- Explains query structure (joins, filters, aggregations)
- Describes semantic intent
- Compares two queries (structural and semantic diff)

#### Onboarding Documentation Synthesis Agent
- Identifies key entities in database
- Detects common patterns
- Generates quick start guide
- Suggests exploration paths

---

### 5. Workspace & Storage

**Purpose**: Isolate data and knowledge per database connection.

**Key Responsibilities**:
- Workspace creation and management
- Schema snapshot storage with fingerprinting
- Explanation caching (keyed by schema fingerprint)
- User annotation storage
- Secure credential storage (OS keychain)

**Storage Strategy**:
- App metadata: SQLite (existing Diesel setup)
- Schema snapshots: JSON in SQLite
- Explanations: Cached in SQLite with fingerprint invalidation
- Credentials: OS keychain (macOS Keychain, Windows Credential Manager, Linux Secret Service)

---

## Data Flow

### Schema Introspection Flow

```mermaid
sequenceDiagram
    participant UI
    participant IPC
    participant Workspace
    participant Provider
    participant Introspection
    participant Cache
    
    UI->>IPC: connect_database(config)
    IPC->>Workspace: create_workspace(config)
    Workspace->>Provider: connect()
    Provider-->>Workspace: connection established
    Workspace->>Introspection: analyze_schema()
    Introspection->>Provider: get_tables()
    Introspection->>Provider: get_columns()
    Introspection->>Provider: get_relationships()
    Introspection->>Introspection: infer_table_roles()
    Introspection->>Introspection: infer_implicit_relationships()
    Introspection->>Cache: save_snapshot(fingerprint, snapshot)
    Introspection-->>Workspace: SchemaSnapshot
    Workspace-->>IPC: Workspace
    IPC-->>UI: Workspace
```

### Explanation Generation Flow

```mermaid
sequenceDiagram
    participant UI
    participant IPC
    participant Agent
    participant LLM
    participant Cache
    participant Knowledge
    
    UI->>IPC: explain_table(workspace_id, table_name)
    IPC->>Cache: get_cached_explanation(entity_id, fingerprint)
    alt Cache Hit
        Cache-->>IPC: Explanation
        IPC-->>UI: Explanation
    else Cache Miss
        IPC->>Agent: explain_table(table, context)
        Agent->>Agent: extract_patterns(table)
        Agent->>LLM: complete(prompt_stage_1)
        LLM-->>Agent: patterns
        Agent->>LLM: complete(prompt_stage_2)
        LLM-->>Agent: semantic_role
        Agent->>LLM: complete(prompt_stage_3)
        LLM-->>Agent: explanation
        Agent->>Agent: link_evidence()
        Agent-->>IPC: TableExplanation
        IPC->>Knowledge: save_explanation(explanation)
        IPC-->>UI: TableExplanation
    end
```

---

## Security & Privacy

### Credential Security
- Store database credentials in OS keychain
- Never log credentials
- Clear credentials from memory after use
- Support SSH key-based authentication

### Read-Only Enforcement
- Validate connection permissions on connect
- Explicitly surface when write permissions detected
- Never execute INSERT, UPDATE, DELETE, or DDL
- Query explanation agent validates read-only SQL

### Local-First Privacy
- All schema metadata and explanations stored locally
- Clear indicator when cloud LLM providers are used
- Option to use local-only LLM models
- No telemetry without explicit opt-in
- No data exfiltration to external servers

### Connection Security
- Support SSH tunneling for remote databases
- Validate SSL/TLS certificates
- Timeout idle connections
- Secure credential transmission

---

## User Experience Principles

### Progressive Disclosure
1. **Connection** → Simple connection dialog
2. **Overview** → High-level database summary
3. **Exploration** → Schema tree and search
4. **Deep Dive** → Detailed explanations on demand

### Fast Time-to-Value
- Connect → Understand within 5 minutes
- Automatic schema analysis on connect
- Pre-generate key entity explanations
- Instant search and filtering

### Clarity & Trust
- Always cite evidence for inferences
- Show confidence scores for inferred relationships
- Allow user annotations and overrides
- Clearly separate facts from inferences

### Exportability
- Export explanations to markdown
- Export onboarding documentation
- Copy-paste friendly formatting

---

## Frontend UI Components

### Connection Management
- **ConnectionDialog**: Database connection configuration (SQLite file path)
- **WorkspaceSwitcher**: Dropdown to switch between database workspaces
- **ConnectionStatus**: Indicator showing connection state and read-only mode

> [!NOTE]
> SSH tunnel support deferred to post-MVP. MVP focuses on local SQLite files only.

### Schema Explorer
- **SchemaTree**: Tree view of tables, views, indexes with search and filtering
- **TableDetailPanel**: Detailed table view (columns, constraints, relationships, stats)
- **RelationshipGraph**: Visual relationship diagram (using `react-flow`)

### Explanation Interface
- **ExplanationPanel**: Display AI-generated explanations with evidence citations
- **ConfidenceIndicator**: Visual indicator of inference confidence
- **AnnotationInput**: User annotation and override system
- **ExportButton**: Export explanations to markdown

### Query Understanding
- **QueryInput**: SQL query input with syntax highlighting (CodeMirror)
- **QueryExplanationView**: Query explanation and structure visualization
- **QueryComparisonView**: Side-by-side query comparison with diff

### Onboarding Dashboard
- **OnboardingDashboard**: Database overview with key entities and patterns
- **QuickStartGuide**: Generated onboarding guide
- **ExportDocumentation**: Export onboarding docs to markdown

### Settings
- **LLMProviderSettings**: Vercel AI Gateway API key configuration
- **ModelSelection**: Choose from available models via Vercel AI Gateway
- **PrivacySettings**: Data privacy and usage controls

---

## IPC Commands

### Database Commands
- `connect_database(config)` → `Workspace`
- `disconnect_database(workspace_id)` → `()`
- `list_workspaces()` → `Vec<Workspace>`
- `delete_workspace(workspace_id)` → `()`

### Schema Commands
- `get_schema(workspace_id)` → `SchemaSnapshot`
- `get_table_details(workspace_id, table_name)` → `TableDetails`
- `search_schema(workspace_id, query)` → `Vec<SearchResult>`

### Explanation Commands
- `explain_table(workspace_id, table_name)` → `TableExplanation`
- `explain_column(workspace_id, table_name, column_name)` → `ColumnExplanation`
- `explain_relationship(workspace_id, relationship_id)` → `RelationshipExplanation`
- `explain_query(workspace_id, sql)` → `QueryExplanation`
- `compare_queries(workspace_id, sql1, sql2)` → `QueryComparison`

### Onboarding Commands
- `generate_onboarding_summary(workspace_id)` → `OnboardingDocument`

### Knowledge Commands
- `save_annotation(workspace_id, entity_id, annotation)` → `()`
- `get_annotations(workspace_id, entity_id)` → `Vec<Annotation>`
- `clear_cache(workspace_id)` → `()`

### LLM Commands
- `configure_llm_provider(config)` → `()`
- `test_llm_provider(config)` → `TestResult`

---

## Database Schema (SQLite for App Metadata)

### Workspaces Table
```sql
CREATE TABLE workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    database_type TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_accessed TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

### Schema Snapshots Table
```sql
CREATE TABLE schema_snapshots (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    snapshot_data TEXT NOT NULL, -- JSON
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);
```

### Explanations Table
```sql
CREATE TABLE explanations (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    entity_type TEXT NOT NULL, -- 'table', 'column', 'relationship', 'query'
    entity_id TEXT NOT NULL,
    explanation TEXT NOT NULL,
    evidence TEXT, -- JSON array of evidence links
    confidence REAL,
    fingerprint TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE INDEX idx_explanations_workspace_entity ON explanations(workspace_id, entity_id);
CREATE INDEX idx_explanations_fingerprint ON explanations(fingerprint);
```

### User Annotations Table
```sql
CREATE TABLE user_annotations (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    annotation TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);
```

---

## Technology Stack

### Frontend
- **Framework**: React 19 ✓ (keeping existing)
- **Language**: TypeScript
- **Routing**: TanStack Router
- **State**: Zustand
- **Styling**: Tailwind CSS 4 ✓ (keeping existing)
- **UI Components**: Base UI, Lucide React
- **Code Editor**: CodeMirror (SQL syntax highlighting)
- **Diagrams**: react-flow (relationship visualization)

### Backend (Rust)
- **Framework**: Tauri 2
- **Database Drivers**:
  - SQLite: Diesel (existing) ✓ MVP
  - PostgreSQL: `tokio-postgres` (future)
  - MySQL: `mysql_async` (future)
- **LLM Integration**:
  - Vercel AI Gateway: `reqwest` (OpenAI-compatible API) ✓ MVP
  - Local: `llama-cpp-rs` (future)
- **Credential Storage**: `keyring-rs`
- **Serialization**: `serde`, `serde_json`
- **Error Handling**: `thiserror`, `anyhow`

### Build & Development
- **Package Manager**: pnpm
- **Build Tool**: Vite
- **Monorepo**: Turborepo
- **Linting**: Oxlint, Ultracite
- **Testing**: Vitest (frontend), cargo test (backend), Docker ✓ (for test databases)
- **Testing**: Vitest (frontend), cargo test (backend)

---

## Implementation Timeline

### Phase 1: Backend Infrastructure (2-3 weeks)
- Database provider abstraction
- SQLite provider (leverage existing Diesel)
- Schema introspection engine
- Workspace and storage layer

### Phase 2: AI Integration (1-2 weeks)
- LLM provider abstraction
- Vercel AI Gateway integration
- Reasoning agents (schema, relationship, query, onboarding)

### Phase 3: Frontend UI (2-3 weeks)
- Connection management
- Schema explorer
- Explanation interface
- Query understanding
- Onboarding dashboard
- Settings

### Phase 4: IPC Layer (1 week)
- Tauri commands for all operations
- Error handling and validation
- State management

### Phase 5: Testing (2 weeks)
- Unit tests (Rust)
- Integration tests (end-to-end flows)
- Manual testing with real databases

### Phase 6: Documentation (1 week)
- Architecture documentation
- User guide
- API reference
- Security documentation

### Phase 7: Polish (1 week)
- Performance optimization
- UI/UX refinements
- Error handling improvements
- Accessibility audit

**Total Estimated Time**: 9-13 weeks for MVP (reduced scope)

---

## Open Questions

### Decisions Made

1. ✅ **Application Name**: TBD (to be decided)
2. ✅ **Initial Database Support**: SQLite only in MVP; PostgreSQL and MySQL deferred
3. ✅ **LLM Strategy**: Cloud-first via Vercel AI Gateway; local LLM deferred
4. ✅ **SSH Tunnel Priority**: Deferred to post-MVP
5. ✅ **UI Framework**: Keep React + Tailwind CSS
6. ✅ **Testing Strategy**: Docker-based test databases

---

## Success Metrics

### Time-to-Understanding
- User can connect and understand database purpose within **5 minutes**
- User can identify key entities within **10 minutes**
- User can explain a complex query within **2 minutes**

### Explanation Quality
- Explanations are accurate (verified against known schemas)
- Explanations cite evidence (100% of inferences linked to schema)
- Confidence scores correlate with accuracy

### Performance
- Schema introspection completes in **< 30 seconds** for 100-table database
- Explanation generation completes in **< 10 seconds** (with cloud LLM)
- UI remains responsive during background operations

### Security
- Zero credential leaks (verified via security audit)
- Read-only enforcement (100% of queries validated)
- Local-first guarantee (no unexpected network requests)
