# Workspace Switching Analysis & Fix Plan

**Date**: 2025-01-28
**Status**: Critical Bugs Identified
**Priority**: High

---

## Executive Summary

This document outlines critical bugs found in the workspace switching mechanism that cause data from one database to appear in another workspace. The analysis identified **3 critical bugs** and **2 important improvements** needed.

### Critical Issues Found

cl

1. **Overview Store Not Cleared on Workspace Switch** (Frontend)
   - Overview statistics from previous workspace persist when switching
   - Causes incorrect table counts to be displayed

2. **Overview Store Lacks Workspace Tracking** (Frontend)
   - No `_currentWorkspaceId` to validate data belongs to current workspace
   - Relies entirely on parent component passing correct workspaceId

3. **ConnectionManager Cache Invalidation** (Backend)
   - Cached providers not invalidated when connection config changes
   - Could return provider with stale SSH tunnels to wrong server

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Critical Bugs](#critical-bugs)
3. [Important Improvements](#important-improvements)
4. [Implementation Plan](#implementation-plan)
5. [Testing Strategy](#testing-strategy)
6. [Rollback Plan](#rollback-plan)

---

## Architecture Overview

### Frontend Store Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    workspaceStore                            │
│  - activeWorkspaceId (source of truth)                      │
│  - connectionStatus                                         │
│  - workspaces[]                                             │
└──────────────────┬──────────────────────────────────────────┘
                   │
                   │ Other stores subscribe to activeWorkspaceId
                   │
      ┌────────────┴────────────┬─────────────┬──────────────┐
      │                         │             │              │
┌─────▼──────┐         ┌────────▼────────┐ ┌──▼──────────┐ ┌──▼───────────┐
│ schemaStore │         │   chatStore     │ │overviewStore│ │   llmStore   │
│             │         │                 │ │             │ │             │
│ Track:      │         │ Track:          │ │ ❌ No track │ │ Track:      │
│ _current    │         │ _current        │ │             │ │ workspace   │
│ WorkspaceId │         │ WorkspaceId     │ │             │ │ Configs map │
└─────────────┘         └─────────────────┘ └─────────────┘ └──────────────┘
      │                         │
      │ Has clearState()        │ Has clearState()
      │ ✅ Working              │ ✅ Working
                                    │
                                    │ ❌ Missing clearState()
                                    │ ❌ No workspace tracking
```

### Backend Connection Management

```
┌─────────────────────────────────────────────────────────────┐
│                   ConnectionManager                          │
│                                                             │
│  providers: RwLock<HashMap<String, CachedProvider>>        │
│                                                             │
│  struct CachedProvider {                                    │
│      provider: Arc<dyn DatabaseProvider>,                  │
│      created_at: Instant,                                  │
│      last_accessed: Instant,                               │
│  }                                                          │
│                                                             │
│  ❌ BUG: No config comparison in get_provider()            │
│     - Returns cached provider even if config changed       │
│     - Could return SSH tunnel to wrong server              │
└─────────────────────────────────────────────────────────────┘
```

---

## Critical Bugs

### Bug #1: Overview Store Not Cleared on Workspace Switch

**Severity**: Critical
**Location**: `src/routes/workspace.$id.tsx` (Line 107-113)

**Description**: When switching between workspaces, the overview store is not cleared, causing overview statistics from the previous workspace to persist.

**Current Code**:

```typescript
// workspace.$id.tsx
const isWorkspaceSwitch =
  lastLoadedWorkspaceId !== null && lastLoadedWorkspaceId !== id;

if (isWorkspaceSwitch) {
  clearSchemaState(); // ✅ Clears schemaStore
  clearChatState(); // ✅ Clears chatStore
  // ❌ Missing: clearOverview()
}
```

**Evidence of Problem**:

1. `overviewStore.clearOverview()` exists but is never called
2. Overview data (tableCount, viewCount) from previous workspace can persist
3. Table count is calculated from `schemaStore.schema.tables` in `DatabaseOverviewPanel.tsx:182`

**Impact**:

- Table counts from Workspace A shown when viewing Workspace B
- Database summary (overview text) shows wrong database
- User sees misleading statistics about database size

**Reproduction Steps**:

1. Connect to Workspace A (5 tables)
2. Switch to Workspace B (10 tables)
3. Observe: Overview still shows 5 tables (from Workspace A)
4. Navigate away and back: Overview might still show stale data

---

### Bug #2: Overview Store Lacks Workspace Tracking

**Severity**: Critical
**Location**: `src/stores/overview-store.ts`

**Description**: The overview store has no `_currentWorkspaceId` field to validate that cached data belongs to the current workspace.

**Current State**:

```typescript
// overview-store.ts
interface OverviewState {
  overview: DatabaseOverview | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  isOffline: boolean;
  lastFetchTime: number | null;
  // ❌ Missing: _currentWorkspaceId
}
```

**Comparison with Other Stores**:

```typescript
// schema-store.ts - ✅ Has tracking
_currentWorkspaceId: string | null;

// chat-store.ts - ✅ Has tracking
_currentWorkspaceId: string | null;

// overview-store.ts - ❌ No tracking
// Relies on parent component to pass correct workspaceId
```

**Why This Matters**:

1. No automatic validation that overview belongs to current workspace
2. `loadOverview(workspaceId)` loads data but doesn't track which workspace
3. If parent component passes wrong workspaceId, no safeguard
4. Race conditions possible: quick workspace switches could load wrong overview

---

### Bug #3: ConnectionManager Cache Invalidation

**Severity**: High
**Location**: `src-tauri/src/database/connection_manager.rs` (Line 74-105)

**Description**: The `get_provider()` method returns cached providers without comparing connection configs. If a workspace's connection config changes, the old provider (with old SSH tunnels) is returned.

**Current Code**:

```rust
// connection_manager.rs
pub async fn get_provider(
    &self,
    workspace_id: &str,
    config: ConnectionConfig,
) -> DbResult<Arc<dyn DatabaseProvider>> {
    let mut providers = self.providers.write().await;

    if let Some(cached) = providers.get_mut(workspace_id) {
        cached.update_access();
        // ❌ Returns cached provider WITHOUT checking if config changed
        return Ok(cached.provider.clone());
    }

    // Creates new provider...
}
```

**The Problem**:

1. `workspace_id` maps to a cached provider
2. `config` parameter (new config) is never compared to cached config
3. If user updates workspace to point to different database, old provider returned
4. Old provider has SSH tunnel to old server

**Scenario**:

```rust
// Workspace 1 points to PostgreSQL Server A
connection_manager.get_provider("workspace-1", config_server_a).await?;

// User updates workspace-1 to point to PostgreSQL Server B
connection_manager.get_provider("workspace-1", config_server_b).await?;

// BUG: Returns cached provider for Server A!
// Provider still has SSH tunnel to Server A
// Queries go to wrong database
```

**Impact**:

- Queries execute against wrong database
- SSH tunnels to old servers remain open
- User sees data from wrong database
- Security risk: accessing unintended systems

**Why This Happens**:

- `CachedProvider` stores only `provider`, `created_at`, `last_accessed`
- Does NOT store the `ConnectionConfig` used to create the provider
- Cannot detect config mismatch

---

## Important Improvements

### Improvement #1: Add Workspace ID Validation to Store Actions

**Severity**: Medium
**Location**: All store files

**Description**: Add defensive checks in store actions to validate workspaceId matches `_currentWorkspaceId`.

**Example Implementation**:

```typescript
// overview-store.ts
loadOverview: async (workspaceId: string) => {
  const currentWorkspaceId = get()._currentWorkspaceId;

  // Defensive check
  if (currentWorkspaceId && currentWorkspaceId !== workspaceId) {
    console.warn("[OverviewStore] Workspace mismatch detected, clearing state");
    set({
      overview: null,
      _currentWorkspaceId: workspaceId,
    });
  }

  set({ _currentWorkspaceId: workspaceId });
  // ... rest of loading logic
};
```

**Benefits**:

- Catches race conditions
- Provides debugging visibility
- Prevents subtle bugs from component errors

---

### Improvement #2: Add Config Comparison to ConnectionManager

**Severity**: Medium
**Location**: `src-tauri/src/database/connection_manager.rs`

**Description**: Store connection config in `CachedProvider` and compare when returning cached providers.

**Proposed Change**:

```rust
struct CachedProvider {
    provider: Arc<dyn DatabaseProvider>,
    config: ConnectionConfig,  // ⚠️ ADD THIS
    created_at: Instant,
    last_accessed: Instant,
}

pub async fn get_provider(
    &self,
    workspace_id: &str,
    config: ConnectionConfig,
) -> DbResult<Arc<dyn DatabaseProvider>> {
    let mut providers = self.providers.write().await;

    if let Some(cached) = providers.get_mut(workspace_id) {
        // ⚠️ ADD THIS: Compare configs
        if cached.config != config {
            // Config changed, remove old provider
            drop(cached);
            providers.remove(workspace_id);
            // Fall through to create new provider
        } else {
            cached.update_access();
            return Ok(cached.provider.clone());
        }
    }

    // Create new provider with new config...
}
```

**Benefits**:

- Prevents returning wrong provider on config change
- Automatically invalidates stale providers
- Ensures SSH tunnels to correct servers

---

## Implementation Plan

### Phase 1: Frontend Fixes (Priority: Critical)

#### Task 1.1: Add Workspace Tracking to Overview Store

**File**: `src/stores/overview-store.ts`

1. Add `_currentWorkspaceId: string | null` to state
2. Update `loadOverview()` to set `_currentWorkspaceId`
3. Add workspace mismatch check (defensive programming)
4. Update `clearOverview()` to reset `_currentWorkspaceId`

**Estimated Complexity**: Low

---

#### Task 1.2: Clear Overview on Workspace Switch

**File**: `src/routes/workspace.$id.tsx`

1. Import `clearOverview` from overview-store
2. Add to store hooks: `const clearOverview = useOverviewStore(s => s.clearOverview)`
3. Call `clearOverview()` in workspace switch logic
4. Verify order: clear before loading new data

**Estimated Complexity**: Low

---

#### Task 1.3: Add Defensive Checks to All Stores

**Files**: `src/stores/*.ts`

For each store action that accepts `workspaceId`:

1. Get current `_currentWorkspaceId`
2. If mismatch detected, log warning and clear state
3. Set `_currentWorkspaceId` to new value

**Stores to Update**:

- `overview-store.ts`
- `schema-store.ts` (already has some checks, enhance)
- `chat-store.ts` (already has some checks, enhance)

**Estimated Complexity**: Medium

---

### Phase 2: Backend Fixes (Priority: High)

#### Task 2.1: Add Config to CachedProvider

**File**: `src-tauri/src/database/connection_manager.rs`

1. Add `config: ConnectionConfig` field to `CachedProvider`
2. Update all `CachedProvider` construction sites
3. Implement `PartialEq` for `ConnectionConfig` if not already
4. Add comparison logic in `get_provider()`

**Estimated Complexity**: Medium

---

#### Task 2.2: Implement Provider Invalidation on Config Change

**File**: `src-tauri/src/database/connection_manager.rs`

1. In `get_provider()`, compare `cached.config` with new `config`
2. If mismatch, remove old provider and create new one
3. Add logging for provider invalidation
4. Ensure old SSH tunnel is closed (Drop trait)

**Estimated Complexity**: Medium

---

#### Task 2.3: Add Workspace Removal from Cache

**File**: `src-tauri/src/services/workspace.rs`

1. Find `update_connection()` method
2. Before updating workspace record, call `connection_manager.remove_provider(workspace_id)`
3. This ensures cache is cleared when config changes

**Estimated Complexity**: Low

---

### Phase 3: Validation & Testing (Priority: High)

#### Task 3.1: Add Unit Tests for Store Clearing

**Files**: New test files for each store

1. Test that `clearState()` resets all fields including `_currentWorkspaceId`
2. Test workspace switch triggers state clearing
3. Test cache keys include workspaceId
4. Test defensive checks catch mismatches

**Estimated Complexity**: Medium

---

#### Task 3.2: Add Integration Test for Workspace Switching

**File**: New test file

1. Create two workspaces with different schemas
2. Switch between workspaces
3. Verify table counts update correctly
4. Verify chat sessions are workspace-isolated
5. Verify overview statistics update
6. Verify no data leakage

**Estimated Complexity**: High

---

## Testing Strategy

### Manual Testing Checklist

**Setup**:

- [ ] Create Workspace A with SQLite database (5 tables)
- [ ] Create Workspace B with PostgreSQL database (10 tables)
- [ ] Create Workspace C with MySQL database (15 tables)

**Test Cases**:

#### TC-WS-01: Basic Workspace Switch

- [ ] Switch to Workspace A
- [ ] Verify table count shows 5
- [ ] Switch to Workspace B
- [ ] Verify table count shows 10
- [ ] Switch to Workspace C
- [ ] Verify table count shows 15

#### TC-WS-02: Schema Data Isolation

- [ ] Load Workspace A, note table names
- [ ] Switch to Workspace B
- [ ] Verify schema tree shows Workspace B tables only
- [ ] Verify no Workspace A table names visible

#### TC-WS-03: Chat Session Isolation

- [ ] Create chat session in Workspace A
- [ ] Switch to Workspace B
- [ ] Verify chat sidebar is empty
- [ ] Create chat session in Workspace B
- [ ] Switch back to Workspace A
- [ ] Verify original chat session still present

#### TC-WS-04: Overview Statistics

- [ ] Load Workspace A
- [ ] Note table count and overview text
- [ ] Switch to Workspace B
- [ ] Verify overview shows Workspace B data
- [ ] Switch back to Workspace A
- [ ] Verify overview shows Workspace A data

#### TC-WS-05: Connection Config Update

- [ ] Create workspace pointing to Database X
- [ ] Connect and verify queries work
- [ ] Update workspace to point to Database Y
- [ ] Connect and verify queries work against Database Y
- [ ] Verify no queries go to Database X

#### TC-WS-06: Rapid Workspace Switching

- [ ] Quickly switch between A → B → C → A
- [ ] Verify no race conditions
- [ ] Verify final state matches Workspace A
- [ ] Check console for warnings/errors

### Automated Testing

**Unit Tests**:

- [ ] Store `clearState()` methods
- [ ] Store workspace mismatch detection
- [ ] Cache key generation
- [ ] ConnectionManager config comparison

**Integration Tests**:

- [ ] Full workspace switch flow
- [ ] Multi-user concurrent access
- [ ] Connection config changes

---

## Rollback Plan

### If Frontend Fixes Cause Issues

**Symptoms**: Application crashes, data loss, or broken navigation

**Rollback Steps**:

1. Revert commits to `src/stores/overview-store.ts` and `src/routes/workspace.$id.tsx`
2. Clear application cache: `rm -rf ~/.local/share/dblens/cache*`
3. Restart application

**Alternative Mitigation**:

- Keep workspace tracking but disable state clearing
- Add feature flag: `ENABLE_OVERVIEW_CLEARING=true`

---

### If Backend Fixes Cause Issues

**Symptoms**: Connection failures, memory leaks, SSH tunnel errors

**Rollback Steps**:

1. Revert commits to `src-tauri/src/database/connection_manager.rs`
2. Rebuild Rust backend: `cargo build --release`
3. Restart application

**Alternative Mitigation**:

- Remove config comparison but keep logging
- Add timeout to provider cache entries
- Manual cache clearing via command

---

## Success Criteria

### Definition of Done

A workspace switch is successful when:

1. ✅ All previous workspace data is cleared from stores
2. ✅ New workspace data loads correctly
3. ✅ Table counts match the actual database
4. ✅ Overview statistics are correct for the workspace
5. ✅ Chat sessions are workspace-isolated
6. ✅ No data leakage between workspaces
7. ✅ No console errors or warnings
8. ✅ SSH tunnels connect to correct servers

### Metrics

- **Zero data leakage incidents** in manual testing
- **100% test pass rate** for new unit tests
- **<100ms** state clearing time
- **No regressions** in existing functionality

---

## Related Issues

This analysis also identified the following non-blocking issues:

1. **Table Count Calculation**: Currently calculated from `schemaStore.schema.tables` in `DatabaseOverviewPanel.tsx`. Should use `overviewStore.overview.tableCount` for consistency.

2. **Offline Mode Caching**: When offline, cached overview might be stale without visual indicator. Should add stale flag similar to `schemaStore.staleFlag`.

3. **Cache Invalidation**: No explicit cache invalidation when workspace connection config changes. Should add cache clearing on config update.

---

## Appendix

### Files Modified

**Frontend**:

- `src/stores/overview-store.ts`
- `src/routes/workspace.$id.tsx`
- `src/stores/schema-store.ts` (defensive checks)
- `src/stores/chat-store.ts` (defensive checks)

**Backend**:

- `src-tauri/src/database/connection_manager.rs`
- `src-tauri/src/services/workspace.rs`

**Tests** (New):

- `src/stores/__tests__/overview-store.test.ts`
- `src/stores/__tests__/workspace-switch.test.ts`
- `src-tauri/tests/workspace-switching.rs`

### References

- Original workspace switching flow: `src/routes/workspace.$id.tsx` (Line 107-140)
- Schema store clearing: `src/stores/schema-store.ts` (Line 151-172, 421-437)
- Chat store clearing: `src/stores/chat-store.ts` (Line 196-202, 641-659)
- ConnectionManager: `src-tauri/src/database/connection_manager.rs` (Line 74-105)

---

**Document Version**: 1.0
**Last Updated**: 2025-01-28
**Authors**: Claude Code Analysis Agent
**Reviewers**: (Pending review)
