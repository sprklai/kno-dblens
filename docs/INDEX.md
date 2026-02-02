# Kno Documentation Index

This file provides a comprehensive index of all markdown documentation in the Kno project.

**Last Updated**: 2026-01-30

---

## Root Level Documentation

| File        | Description                             | Purpose                         |
| ----------- | --------------------------------------- | ------------------------------- |
| `README.md` | Project overview, quick start, features | Main project entry point        |
| `PLAN.md`   | Complete implementation roadmap         | Phase-by-phase development plan |
| `TODO.md`   | Pending tasks and future improvements   | Current work tracking           |
| `LICENSE`   | MIT License                             | Legal terms                     |

---

## Code Standards & Guidelines

| File                      | Description                                 | Location      |
| ------------------------- | ------------------------------------------- | ------------- |
| `CLAUDE.md`               | Project code standards (Tauri, React, Rust) | `/.claude/`   |
| `CLAUDE.md`               | Frontend React/TypeScript standards         | `/src/`       |
| `CLAUDE.md`               | Backend Rust standards                      | `/src-tauri/` |
| `copilot-instructions.md` | GitHub Copilot configuration                | `/.github/`   |
| `ACCESSIBILITY.md`        | Accessibility guidelines                    | `/src/`       |

---

## `/docs/` - Main Documentation

All documentation is now organized into thematic subdirectories for easier navigation.

### Root Level

| File | Description | Purpose |
|------|-------------|---------|
| [RELEASING.md](RELEASING.md) | Version management and release automation | Release guide |

---

## `/docs/phases/` - Implementation Phase Documentation

Phase-by-phase implementation documentation covering the complete development roadmap.

| Phase   | File                                         | Description                             |
| ------- | -------------------------------------------- | --------------------------------------- |
| 1.1     | `PHASE_1.1_DATABASE_PROVIDER_ABSTRACTION.md` | Database provider trait design          |
| 1.2     | `PHASE_1.2_SQLITE_PROVIDER.md`               | SQLite provider implementation          |
| 1.3     | `PHASE_1.3_SCHEMA_INTROSPECTION_ENGINE.md`   | Schema introspection service            |
| 1.4     | `PHASE_1.4_SCHEMA_FINGERPRINTING.md`         | Table role detection                    |
| 1.5     | `PHASE_1.5_WORKSPACE_MANAGEMENT.md`          | Workspace CRUD operations               |
| 1.5/1.6 | `PHASE_1.5_1.6_WALKTHROUGH.md`               | Workspace & knowledge store walkthrough |
| 1.6     | `PHASE_1.6_KNOWLEDGE_STORE.md`               | Knowledge persistence                   |
| 1.7     | `PHASE_1.7_CREDENTIAL_STORE.md`              | OS keyring integration                  |
| 1.8     | `PHASE_1.8_DATABASE_MIGRATIONS.md`           | Diesel ORM migrations                   |
| 2.1     | `PHASE_2.1_LLM_PROVIDER_ABSTRACTION.md`      | LLM provider trait                      |
| 2.2     | `PHASE_2.2_VERCEL_AI_GATEWAY_PROVIDER.md`    | Vercel AI integration                   |
| 2.3     | `PHASE_2.3_PROMPT_TEMPLATE_SYSTEM.md`        | Prompt templates                        |
| 2.4     | `PHASE_2.4_SCHEMA_INTERPRETATION_AGENT.md`   | Schema interpretation AI                |
| 2.5     | `PHASE_2.5_RELATIONSHIP_INFERENCE_AGENT.md`  | Relationship detection AI               |
| 2.6     | `PHASE_2.6_QUERY_EXPLANATION_AGENT.md`       | Query explanation AI                    |
| 2.7     | `PHASE_2.7_ONBOARDING_AGENT.md`              | Onboarding documentation AI             |
| 2.8     | `PHASE_2.8_EXPLANATION_CACHE.md`             | Explanation caching                     |
| 3.2     | `PHASE_3.2_SCHEMA_EXPLORER.md`               | Schema browser UI                       |
| 3.4     | `PHASE_3.4_QUERY_UNDERSTANDING.md`           | Query understanding UI                  |
| 3.5     | `PHASE_3.5_ONBOARDING_DASHBOARD.md`          | Onboarding dashboard UI                 |
| 3.6     | `PHASE_3.6_SETTINGS.md`                      | Settings UI                             |
| 3.7     | `PHASE_3.7_STATE_MANAGEMENT.md`              | Zustand stores                          |
| 3.8     | `PHASE_3.8_ROUTING.md`                       | TanStack Router                         |
| 4.1     | `PHASE_4.1_DATABASE_COMMANDS.md`             | Database Tauri commands                 |
| 4.2     | `PHASE_4.2_SCHEMA_COMMANDS.md`               | Schema Tauri commands                   |
| 4.3     | `PHASE_4.3_EXPLANATION_COMMANDS.md`          | Explanation Tauri commands              |
| 4.4     | `PHASE_4.4_ONBOARDING_COMMANDS.md`           | Onboarding Tauri commands               |
| 4.5     | `PHASE_4.5_KNOWLEDGE_COMMANDS.md`            | Knowledge Tauri commands                |
| 4.6     | `PHASE_4.6_LLM_COMMANDS.md`                  | LLM Tauri commands                      |
| 4.7     | `PHASE_4.7_COMMAND_REGISTRATION.md`          | Command registration                    |
| 5.1     | `PHASE_5.1_BACKEND_UNIT_TESTS.md`            | Backend unit tests                      |
| 5.2     | `PHASE_5.2_BACKEND_INTEGRATION_TESTS.md`     | Backend integration tests               |

---

## `/docs/architecture/` - Architecture & Design

| File                          | Description                          | Purpose       |
| ----------------------------- | ------------------------------------ | ------------- |
| `AI_MULTI_PROVIDER_DESIGN.md` | AI provider abstraction architecture | System design |

---

## `/docs/features/` - Feature Documentation

| File                    | Description                    | Topic        |
| ----------------------- | ------------------------------ | ------------ |
| `CHAT_FUNCTIONALITY.md` | Database chat interface design | Feature spec |

---

## `/docs/reports/` - Quality Reports

| File                     | Description                  | Purpose        |
| ------------------------ | ---------------------------- | -------------- |
| `CODE_QUALITY_REPORT.md` | Sprint 1-3 completion status | Quality report |
| `CODE_REVIEW_SUMMARY.md` | Code review findings         | Review summary |

---

## `/docs/guides/` - User Guides

| File                 | Description                  | Topic      |
| -------------------- | ---------------------------- | ---------- |
| `A_EXAMPLES_USES.md` | Usage examples and use cases | User guide |

---

## `/docs/changelog/` - Change Documentation

| File                      | Description                    | Purpose    |
| ------------------------- | ------------------------------ | ---------- |
| `DEFAULT_MODEL_CHANGE.md` | LLM model change documentation | Change log |

---

## `/docs/security/` - Security Documentation

| File                           | Description                   | Topic    |
| ------------------------------ | ----------------------------- | -------- |
| `SECURE_STORAGE.md`            | Secure storage implementation | Security |
| `SECURE_STORAGE_QUICKSTART.md` | Secure storage quick start    | Security |
| `KEYCHAIN_MIGRATION.md`        | Keyring migration guide       | Security |

---

## `/docs/database/` - Database Documentation

| File                              | Description                                      | Topic           |
| --------------------------------- | ------------------------------------------------ | --------------- |
| `CONNECTION_DIALOG_V2.md`         | Database-agnostic connection dialog UI           | Frontend        |
| `PostgreSQL-Support.md`           | PostgreSQL database support                      | Database        |
| `DATABASE_CONNECTION_METHODS.md`  | Comprehensive connection methods guide           | Connections     |
| `DATABASE_CONNECTION_PROBLEMS.md` | Common problems and solutions                    | Troubleshooting |
| `TESTING_DATABASE_CONNECTIONS.md` | Testing procedures for all database types        | Testing         |
| `GIANT_DATABASE_HANDLING.md`      | Strategies for large-scale databases             | Performance     |
| `MONGODB_DOCUMENT_DATABASES.md`   | MongoDB and document database integration design | Architecture    |
| `MONGODB_CONNECTION_GUIDE.md`     | MongoDB connection guide (user documentation)    | User Guide      |

---

## `/docs/network/` - Networking Documentation

| File            | Description                        | Purpose    |
| --------------- | ---------------------------------- | ---------- |
| `SSH_TUNNEL.md` | SSH tunneling for remote databases | Networking |

---

## `/docs/roadmap/` - Roadmap Documentation

| File                                   | Description               | Purpose |
| -------------------------------------- | ------------------------- | ------- |
| `ROADMAP_SHORT_AND_LONG_TERM_FIXES.md` | Short and long term fixes | Roadmap |

---

## `/docs/ux/` - UX & UI Documentation

| File                    | Description        | Topic    |
| ----------------------- | ------------------ | -------- |
| `UI_UX_IMPROVEMENTS.md` | UI/UX enhancements | Frontend |

---

## `/docs/accessibility/` - Accessibility Documentation

| File                            | Description        | Topic         |
| ------------------------------- | ------------------ | ------------- |
| `ACCESSIBILITY_IMPROVEMENTS.md` | A11y enhancements  | Accessibility |
| `KEYBOARD_NAVIGATION.md`        | Keyboard shortcuts | UX            |

---

## `/docs/debugging/` - Debugging Guides

| File               | Description                                 | Use Case        |
| ------------------ | ------------------------------------------- | --------------- |
| `DEBUG_API_KEY.md` | API key persistence debugging guide         | Troubleshooting |
| `FINAL_FIX.md`     | API key persistence final fix documentation | Reference       |

---

## `/docs/ui-fixes/` - UI Fixes

| File                            | Description               | Issue Fixed               |
| ------------------------------- | ------------------------- | ------------------------- |
| `SPLASH_SCREEN_FIX.md`          | Splash screen delay fix   | Double initialization     |
| `SPLASH_SCREEN_POSITION_FIX.md` | Splash screen positioning | Window position conflicts |

---

## `/docs/plans/` - Implementation Plans

| File                                                        | Description                                                   | Date       |
| ----------------------------------------------------------- | ------------------------------------------------------------- | ---------- |
| `TASKS_MONGODB.md`                                          | MongoDB integration tasks (~95% complete, 66 tasks)           | 2026-01-30 |
| `TASKS_SUPABASE.md`                                         | Supabase database integration tasks (48 tasks)                | 2025-01-24 |
| `TASKS_I18N.md`                                             | Internationalization implementation tasks (45 tasks)          | 2026-02-01 |
| `2025-01-24-database-overview-confidence.md`                | Database overview confidence design                           | 2025-01-24 |
| `2025-01-24-database-overview-confidence-implementation.md` | Database overview confidence implementation                   | 2025-01-24 |
| `2025-01-24-explanation-verbosity-design.md`                | Explanation verbosity design                                  | 2025-01-24 |
| `2025-01-24-explanation-verbosity-implementation.md`        | Explanation verbosity implementation                          | 2025-01-24 |
| `2025-01-26-enterprise-caching-strategy-design.md`          | Enterprise-grade caching strategy (tauri-store, offline, SWR) | 2025-01-26 |

---

## `/docs/testing/` - Testing Documentation

| File                | Description                        | Type    |
| ------------------- | ---------------------------------- | ------- |
| `TEST_CHECKLIST.md` | API key persistence test checklist | Testing |

## `/docs/` Root Level - Testing Documentation

| File                        | Description                        | Type    |
| --------------------------- | ---------------------------------- | ------- |
| `MANUAL_TESTING_MONGODB.md` | MongoDB integration test checklist | Testing |

---

## Docker Test Documentation

| File                  | Description                  | Location                 |
| --------------------- | ---------------------------- | ------------------------ |
| `README.md`           | Test infrastructure overview | `/dockertests/`          |
| `POSTGRES_TESTING.md` | PostgreSQL testing guide     | `/dockertests/tests/`    |
| `README.md`           | PostgreSQL container setup   | `/dockertests/postgres/` |

---

## Documentation Statistics

| Category                      | Count     |
| ----------------------------- | --------- |
| Phase Documentation (1.x-5.x) | 32 files  |
| Feature Documentation         | 12 files  |
| Database Documentation        | 8 files   |
| Network Documentation         | 1 file    |
| Implementation Details        | 2 files   |
| Debugging Guides              | 2 files   |
| UI Fixes                      | 2 files   |
| Plans                         | 7 files   |
| Testing                       | 2 files   |
| **Total docs/**               | ~68 files |

---

## Quick Navigation

### For New Contributors

1. Start with `README.md` (project overview)
2. Read `PLAN.md` (implementation roadmap)
3. Review `CLAUDE.md` files (code standards)
4. Check `TODO.md` (current tasks)

### For Feature Development

1. Review relevant `PHASE_*` documentation
2. Check `docs/implementation/` for technical details
3. See `docs/plans/` for dated implementation plans

### For Troubleshooting

1. Check `docs/debugging/` for known issues
2. Review `docs/ui-fixes/` for UI problems
3. See `docs/testing/` for test procedures

### For Database Providers

1. `DATABASE_CONNECTION_METHODS.md` - All connection methods (local, Docker, remote, SSH)
2. `DATABASE_CONNECTION_PROBLEMS.md` - Troubleshooting connection issues
3. `TESTING_DATABASE_CONNECTIONS.md` - Testing procedures
4. `GIANT_DATABASE_HANDLING.md` - Large database strategies
5. `PostgreSQL-Support.md` - PostgreSQL implementation
6. `SSH_TUNNEL.md` - SSH tunneling
7. `MONGODB_CONNECTION_GUIDE.md` - MongoDB connection guide
8. `MONGODB_DOCUMENT_DATABASES.md` - MongoDB architecture design
9. `MANUAL_TESTING_MONGODB.md` - MongoDB test checklist

---

## Related Files

| Location      | Files                        | Purpose              |
| ------------- | ---------------------------- | -------------------- |
| `/.agent/`    | 180+ agent/skill definitions | AI development tools |
| `/src/`       | Component-level docs         | Frontend code        |
| `/src-tauri/` | Provider implementations     | Backend code         |
