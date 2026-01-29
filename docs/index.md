# dblens Documentation Index

Complete documentation for the dblens (Kno) database comprehension tool.

---

## Quick Links

- [README](../README.md) - Project overview and quick start
- [Implementation Plan](../PLAN.md) - Complete architecture and design
- [Task Breakdown](../TASKS.md) - Detailed implementation tasks

---

## Active Issues & Analysis

### Workspace Switching Analysis

- [Workspace Switching Analysis & Fix Plan](workspace-switching-analysis.md)
  - Critical bugs identified in workspace switching mechanism
  - Data leakage between workspaces
  - Table count display issues
  - Complete implementation plan with task breakdown

- [Workspace Switching Implementation Tasks](workspace-switching-tasks.md)
  - 12 granular tasks across 4 phases
  - Acceptance criteria and verification steps
  - Estimated 10-12 hours of work

---

## Phase Documentation

### Phase 1: Backend Infrastructure

- [Phase 1.1: Database Provider Abstraction](phases/PHASE_1.1_DATABASE_PROVIDER_ABSTRACTION.md)
- [Phase 1.2: SQLite Provider](phases/PHASE_1.2_SQLITE_PROVIDER.md)
- [Phase 1.3: Schema Introspection Engine](phases/PHASE_1.3_SCHEMA_INTROSPECTION_ENGINE.md)
- [Phase 1.4: Schema Fingerprinting](phases/PHASE_1.4_SCHEMA_FINGERPRINTING.md)
- [Phase 1.5: Workspace Management](phases/PHASE_1.5_WORKSPACE_MANAGEMENT.md)
- [Phase 1.6: Knowledge Store](phases/PHASE_1.6_KNOWLEDGE_STORE.md)
- [Phase 1.7: Credential Store](phases/PHASE_1.7_CREDENTIAL_STORE.md)
- [Phase 1.8: Database Migrations](phases/PHASE_1.8_DATABASE_MIGRATIONS.md)

### Phase 2: AI Integration

- [Phase 2.1: LLM Provider Abstraction](phases/PHASE_2.1_LLM_PROVIDER_ABSTRACTION.md)
- [Phase 2.2: Vercel AI Gateway Provider](phases/PHASE_2.2_VERCEL_AI_GATEWAY_PROVIDER.md)
- [Phase 2.3: Prompt Template System](phases/PHASE_2.3_PROMPT_TEMPLATE_SYSTEM.md)
- [Phase 2.4: Schema Interpretation Agent](phases/PHASE_2.4_SCHEMA_INTERPRETATION_AGENT.md)
- [Phase 2.5: Relationship Inference Agent](phases/PHASE_2.5_RELATIONSHIP_INFERENCE_AGENT.md)
- [Phase 2.6: Query Explanation Agent](phases/PHASE_2.6_QUERY_EXPLANATION_AGENT.md)
- [Phase 2.7: Onboarding Documentation Agent](phases/PHASE_2.7_ONBOARDING_AGENT.md)
- [Phase 2.8: Explanation Cache](phases/PHASE_2.8_EXPLANATION_CACHE.md)

### Phase 3: Frontend UI

- [Phase 3.2: Schema Explorer](phases/PHASE_3.2_SCHEMA_EXPLORER.md)
- [Phase 3.4: Query Understanding](phases/PHASE_3.4_QUERY_UNDERSTANDING.md)
- [Phase 3.5: Onboarding Dashboard](phases/PHASE_3.5_ONBOARDING_DASHBOARD.md)
- [Phase 3.6: Settings](phases/PHASE_3.6_SETTINGS.md)
- [Phase 3.7: State Management](phases/PHASE_3.7_STATE_MANAGEMENT.md)
- [Phase 3.8: Routing](phases/PHASE_3.8_ROUTING.md)

### Phase 4: IPC Commands

- [Phase 4.1: Database Commands](phases/PHASE_4.1_DATABASE_COMMANDS.md)
- [Phase 4.2: Schema Commands](phases/PHASE_4.2_SCHEMA_COMMANDS.md)
- [Phase 4.3: Explanation Commands](phases/PHASE_4.3_EXPLANATION_COMMANDS.md)
- [Phase 4.4: Onboarding Commands](phases/PHASE_4.4_ONBOARDING_COMMANDS.md)
- [Phase 4.5: Knowledge Commands](phases/PHASE_4.5_KNOWLEDGE_COMMANDS.md)

---

## Database Documentation

- [ConnectionDialogV2](database/CONNECTION_DIALOG_V2.md) - Database-agnostic connection dialog UI
- [Database Connection Methods](database/DATABASE_CONNECTION_METHODS.md) - Local, Docker, remote, and SSH tunnel connections
- [Database Connection Problems](database/DATABASE_CONNECTION_PROBLEMS.md) - Common issues and solutions
- [Testing Database Connections](database/TESTING_DATABASE_CONNECTIONS.md) - Comprehensive testing procedures
- [Giant Database Handling](database/GIANT_DATABASE_HANDLING.md) - Strategies for large-scale databases
- [MongoDB & Document Databases](database/MONGODB_DOCUMENT_DATABASES.md) - MongoDB integration design
- [PostgreSQL Support](database/PostgreSQL-Support.md) - PostgreSQL implementation details

---

## Network Documentation

- [SSH Tunnel Support](network/SSH_TUNNEL.md) - SSH tunnel implementation and usage

---

## Plans

- [Supabase Integration Plan](plans/TASKS_SUPABASE.md) - Supabase database integration tasks (26-38 hours)
- [MongoDB Integration Plan](plans/TASKS_MONGODB.md) - MongoDB and NoSQL database integration tasks (178-239 hours)

---

## Contributing

For development guidelines, see:

- Frontend: [src/CLAUDE.md](../src/CLAUDE.md)
- Backend: [src-tauri/CLAUDE.md](../src-tauri/CLAUDE.md)

---

**Last Updated**: 2025-01-28
