# TODO - Kno Database Comprehension Tool

This file tracks pending tasks and future improvements for the Kno project.

**Last Updated**: 2025-01-25
**Status**: Sprint 1-3 Complete (12/12 tasks) - See [CODE_QUALITY_REPORT.md](docs/reports/CODE_QUALITY_REPORT.md)

---

## Pending Feature Work

### SSH Tunnel Support - Testing Phase (~95% Complete)

**Status**: Keyring integration complete, testing and documentation pending
**See**: [docs/implementation/planssh.md](docs/implementation/planssh.md)
**Priority**: 🟡 Important

#### Completed

- ✅ **Keyring Integration for SSH Credentials**
  - Store SSH password when connection is created (`create_workspace_command`)
  - Store SSH passphrase when private key with passphrase is used
  - Retrieve credentials from keyring on connection (`load_credentials_for_workspace`)
  - Clear credentials on workspace deletion (`delete_workspace`)
  - Save SSH credentials during workspace update (`update_connection`)
  - CredentialStore types implemented (SshPassword, SshPassphrase)

#### Remaining Tasks

- [ ] **Integration Tests** (3-4 hours) 🟢 Low Priority

- [ ] **Integration Tests** (3-4 hours) 🟢 Low Priority
  - Create `src-tauri/tests/integration_ssh.rs`
  - Test SSH tunnel lifecycle (establish, maintain, close)
  - Test password and private key authentication
  - Test PostgreSQL/MySQL connection through SSH tunnel
  - Test error handling (auth failures, network issues, port conflicts)

- [ ] **Docker Test Environment** (1-2 hours) 🟢 Low Priority
  - Create `docker-compose-ssh.yml`
  - OpenSSH server container
  - PostgreSQL container (behind SSH)
  - MySQL container (behind SSH)
  - Generate test SSH keys

- [ ] **Manual Testing & Documentation** (1-2 hours) 🟢 Low Priority
  - Complete manual testing checklist
  - Test credential storage/retrieval from keyring
  - Update user documentation with SSH setup guide
  - Add troubleshooting section

**Estimated Remaining**: 6-10 hours

---

### Accessibility Improvements - Manual Testing Phase (~90% Complete)

**Status**: Code implementation complete, manual testing pending
**See**: [docs/features/accessibility/ACCESSIBILITY_IMPROVEMENTS.md](docs/features/accessibility/ACCESSIBILITY_IMPROVEMENTS.md)
**Priority**: 🟢 Low Priority

#### Remaining Tasks

- [ ] Manual testing with keyboard navigation
- [ ] Manual testing with screen readers (NVDA, JAWS, VoiceOver)
- [ ] Cross-browser verification
- [ ] User testing with disabled users (optional)

**Estimated Remaining**: 2-4 hours

---

### Vercel AI Gateway Provider - Future Enhancements

**Status**: Core functionality complete, optional features not implemented
**See**: [docs/phases/PHASE_2.2_VERCEL_AI_GATEWAY_PROVIDER.md](docs/phases/PHASE_2.2_VERCEL_AI_GATEWAY_PROVIDER.md)
**Priority**: 🟢 Low Priority

#### Unimplemented Features

- [ ] **Function Calling Support**
  - `supports_tools()` returns `true` but not implemented yet
- [ ] **Cost Tracking**
  - Token usage returned but not tracked/stored
- [ ] **Model Discovery**
  - Must know model names in advance, no dynamic discovery
- [ ] **Prompt Caching**
  - Each request is independent, no caching

**Estimated Remaining**: 8-12 hours

---

### Explanation Cache - Agent Integration

**Status**: Cache implemented, agents still using KnowledgeStore directly
**See**: [docs/phases/PHASE_2.8_EXPLANATION_CACHE.md](docs/phases/PHASE_2.8_EXPLANATION_CACHE.md)
**Priority**: 🟢 Low Priority

#### Remaining Tasks

- [ ] Update agents to use `ExplanationCache` instead of directly accessing `KnowledgeStore`
  - Phase 2.4: Schema Interpretation Agent
  - Phase 2.5: Relationship Inference Agent
  - Phase 2.6: Query Explanation Agent
  - Phase 2.7: Onboarding Documentation Agent

**Estimated Remaining**: 2-3 hours

---

### Supabase Database Integration (0% Complete)

**Status**: Not started - Planned feature
**See**: [docs/plans/TASKS_SUPABASE.md](docs/plans/TASKS_SUPABASE.md)

**Overview**: Add specialized support for Supabase-hosted PostgreSQL databases with SSH tunneling capabilities.

#### Phase 6.1: Connection String Parser (0/9 tasks)

- [ ] Design `SupabaseConfig` struct and `SupabaseConnectionMode` enum
- [ ] Implement connection string parser (direct, pooler, transaction modes)
- [ ] Add project ID and region extraction
- [ ] Write unit tests (8-10 tests)

#### Phase 6.2: Supabase Provider Extension (0/12 tasks)

- [ ] Create `SupabaseProvider` extending PostgreSQL provider
- [ ] Implement Supabase metadata detection (auth, storage, functions schemas)
- [ ] Add extension detection (pgcrypto, pgjwt, etc.)
- [ ] Enforce SSL (required for Supabase)
- [ ] Write unit tests (9-12 tests)

#### Phase 6.3: Supabase UI Integration (0/8 tasks)

- [ ] Create TypeScript types for Supabase configuration
- [ ] Build `SupabaseConnectionConfig` component (~350 lines)
- [ ] Add connection string parser UI
- [ ] Integrate with connection dialog

#### Phase 6.4: Backend Commands (0/4 tasks)

- [ ] Add `parse_supabase_connection_string_command`
- [ ] Add `create_supabase_workspace_command`
- [ ] Add `get_supabase_metadata_command`
- [ ] Register commands in lib.rs

#### Phase 6.5: Workspace Store Updates (0/3 tasks)

- [ ] Update workspace store for Supabase connections
- [ ] Add `parseSupabaseConnectionString` method
- [ ] Add `createSupabaseWorkspace` method

#### Phase 6.6: Schema Enrichment (0/6 tasks)

- [ ] Detect auth schema (users, identities, sessions)
- [ ] Detect storage schema (buckets, objects)
- [ ] Detect functions schema (deployments)
- [ ] Detect real-time subscriptions
- [ ] Enumerate Supabase helper functions

#### Phase 6.7: Testing & Documentation (0/6 tasks)

- [ ] Integration tests (10-12 tests)
- [ ] Docker test environment (Supabase-like setup)
- [ ] Unit tests (25-30 total)
- [ ] Manual testing checklist
- [ ] User documentation
- [ ] Developer documentation

**Total Phase 6 Tasks**: 48 tasks (0 completed)
**Estimated Effort**: 26-38 hours
**Priority**: Medium (Supabase is popular but can connect via standard PostgreSQL)

---

## Optional Future Work

### Code Quality Improvements

#### [🟢 Low Priority] Extract Magic Numbers to Constants

**File**: `src-tauri/src/services/introspection.rs`
**Lines**: 228, 242, 309

Extract hard-coded threshold values to named constants:

```rust
const JUNCTION_TABLE_FK_COUNT: usize = 2;
const JUNCTION_TABLE_MAX_COLUMNS: usize = 4;
```

**Impact**: Better code readability and maintainability

---

#### [🟢 Low Priority] Split Large Files

| File                                        | Lines | Action                     |
| ------------------------------------------- | ----- | -------------------------- |
| `src-tauri/src/services/introspection.rs`   | 1,910 | Split into focused modules |
| `src-tauri/src/ai/agents/query_agent.rs`    | 1,170 | Reduce complexity          |
| `src/components/TableDetailPanel.tsx`       | 676   | Extract sub-components     |
| `src/components/ConnectionDialogSimple.tsx` | 595   | Extract form sections      |

---

#### [🟢 Low Priority] Standardize Error Message Formatting

**Files**: All database provider files

Create unified error message templates:

```rust
const ERR_FAILED_TO_QUERY: &str = "Failed to query tables: {}";
const ERR_CONNECTION_TEST_FAILED: &str = "Connection test failed: {}";
```

---

#### [🟢 Low Priority] Verify/Remove Unused Variable Warning

**File**: `src-tauri/src/database/providers/postgresql.rs`
**Line**: 291

Run `cargo clippy` to verify if this is a real issue or false positive.

---

### Future Enhancements

#### [🟢 Low Priority] SSH Tunnel Enhancements

**See**: [docs/implementation/planssh.md](docs/implementation/planssh.md)

- [ ] SSH host key verification
- [ ] known_hosts file management
- [ ] Certificate-based authentication
- [ ] SSH agent support

---

#### [🟢 Low Priority] Create Shared UI Components

- `LoadingState` component
- `ErrorState` component
- `EmptyState` component

**Impact**: Consistent UX across the application

---

#### [🟢 Low Priority] Semantic Color Tokens

**Action**: Centralize color management in theme configuration

**Impact**: Better theme consistency and easier dark mode support

---

#### [🟢 Low Priority] Comprehensive Re-render Optimization

**Action**: Audit and optimize component re-renders using React DevTools Profiler

---

#### [🟢 Low Priority] Pre-commit Hooks for Code Quality

**Tools to consider**:

- `cargo-machete` for unused code detection
- Duplication detection in CI/CD
- Automated formatting checks

---

## Completed Work

### Sprint 1: Critical Issues ✅

1. ✅ Fix Missing `TableData` Import
2. ✅ Fix Generic Argument Errors in Schema Agent Tests
3. ✅ Fix setState During Render in Frontend
4. ✅ Verify unwrap() Fix in SQLite Provider

### Sprint 2: High Impact Issues ✅

5. ✅ Extract Shared `getVerbosity()` Utility
6. ✅ Extract Shared `extract_confidence()` Utility
7. ✅ Remove console.log Statements
8. ✅ Fix Type Safety - Replace `invoke<any>` with Proper Types
9. ✅ Create Shared Hook for API Key Fetching Pattern

### Sprint 3: Code Reduction ✅

10. ✅ Refactor Test Mocks - Single Shared MockProvider
11. ✅ Simplify Query Agent - Extract Helper Function
12. ✅ Add React.memo for Performance

**Total Code Reduction**: ~850 lines

---

## Task Priority Legend

- 🔴 **Critical**: Fix immediately (blocking compilation or runtime errors)
- 🟡 **Important**: Fix soon (affects code quality/maintainability)
- 🟢 **Low Priority**: Nice to have (improvements but not urgent)

---

**Related Documentation**:

- [CODE_QUALITY_REPORT.md](docs/reports/CODE_QUALITY_REPORT.md) - Detailed code quality analysis
- [PLAN.md](PLAN.md) - Implementation roadmap
- [docs/implementation/planssh.md](docs/implementation/planssh.md) - SSH tunnel implementation plan
- [docs/features/accessibility/ACCESSIBILITY_IMPROVEMENTS.md](docs/features/accessibility/ACCESSIBILITY_IMPROVEMENTS.md) - Accessibility improvements
