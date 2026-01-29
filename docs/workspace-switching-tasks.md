# Workspace Switching Fix - Implementation Task List

**Project**: dblens - Database Comprehension Tool
**Status**: Ready for Implementation
**Estimated Duration**: 3-4 days

---

## Task Overview

This document breaks down the workspace switching fixes into granular, actionable tasks. Each task includes acceptance criteria and verification steps.

---

## Phase 1: Frontend Critical Fixes

### Task 1.1: Add Workspace Tracking to Overview Store

**File**: `src/stores/overview-store.ts`
**Priority**: Critical
**Estimated Time**: 30 minutes
**Dependencies**: None

**Description**:
Add `_currentWorkspaceId` tracking to the overview store to enable workspace validation and prevent data leakage.

**Implementation Steps**:

1. **Update State Interface**:

   ```typescript
   interface OverviewState {
     overview: DatabaseOverview | null;
     _currentWorkspaceId: string | null; // ADD THIS
     isLoading: boolean;
     isRefreshing: boolean;
     error: string | null;
     isOffline: boolean;
     lastFetchTime: number | null;
   }
   ```

2. **Update Initial State**:

   ```typescript
   const initialState: OverviewState = {
     overview: null,
     _currentWorkspaceId: null, // ADD THIS
     isLoading: false,
     isRefreshing: false,
     error: null,
     isOffline: false,
     lastFetchTime: null,
   };
   ```

3. **Update loadOverview() Action**:

   ```typescript
   loadOverview: async (workspaceId: string) => {
     const { _currentWorkspaceId } = get();

     // Defensive check: workspace mismatch
     if (_currentWorkspaceId && _currentWorkspaceId !== workspaceId) {
       console.warn(
         "[OverviewStore] Workspace mismatch detected. " +
           `Current: ${_currentWorkspaceId}, Requested: ${workspaceId}. Clearing state.`
       );
       set({
         overview: null,
         lastFetchTime: null,
       });
     }

     set({
       _currentWorkspaceId: workspaceId, // SET TRACKER
       isLoading: true,
       error: null,
     });
     // ... rest of loading logic
   };
   ```

4. **Update clearOverview() Action**:
   ```typescript
   clearOverview: () => {
     set({
       overview: null,
       _currentWorkspaceId: null, // RESET TRACKER
       isLoading: false,
       isRefreshing: false,
       error: null,
       isOffline: false,
       lastFetchTime: null,
     });
   };
   ```

**Acceptance Criteria**:

- [ ] `_currentWorkspaceId` field added to state
- [ ] `loadOverview()` sets `_currentWorkspaceId` when loading
- [ ] `clearOverview()` resets `_currentWorkspaceId` to null
- [ ] Defensive check logs warning on workspace mismatch
- [ ] No TypeScript errors

**Verification**:

1. Open browser DevTools console
2. Load workspace, check store state has `_currentWorkspaceId` set
3. Switch workspaces, verify warning appears if mismatch
4. Call `clearOverview()`, verify `_currentWorkspaceId` becomes null

---

### Task 1.2: Clear Overview on Workspace Switch

**File**: `src/routes/workspace.$id.tsx`
**Priority**: Critical
**Estimated Time**: 15 minutes
**Dependencies**: Task 1.1

**Description**:
Call `clearOverview()` when switching between workspaces to prevent stale overview data from persisting.

**Implementation Steps**:

1. **Import clearOverview**:

   ```typescript
   import { useOverviewStore } from "@/stores/overview-store";

   // In component:
   const clearOverview = useOverviewStore((s) => s.clearOverview);
   ```

2. **Add to Workspace Switch Logic**:

   ```typescript
   // Find the workspace switch block (around line 107-113)
   const isWorkspaceSwitch =
     lastLoadedWorkspaceId !== null && lastLoadedWorkspaceId !== id;

   if (isWorkspaceSwitch) {
     clearSchemaState();
     clearChatState();
     clearOverview(); // ADD THIS
   }
   ```

3. **Verify Order**: Ensure `clearOverview()` is called BEFORE `loadOverview()`

**Acceptance Criteria**:

- [ ] `clearOverview` imported and used
- [ ] Called in workspace switch block
- [ ] Called before loading new overview
- [ ] No TypeScript errors

**Verification**:

1. Create Workspace A with 5 tables
2. Create Workspace B with 10 tables
3. Switch to Workspace A, note table count
4. Switch to Workspace B
5. **CRITICAL**: Verify table count shows 10, not 5
6. Switch back to Workspace A
7. **CRITICAL**: Verify table count shows 5, not 10

---

### Task 1.3: Enhance Schema Store Defensive Checks

**File**: `src/stores/schema-store.ts`
**Priority**: Medium
**Estimated Time**: 20 minutes
**Dependencies**: None

**Description**:
Add enhanced defensive checks to schema store to catch workspace mismatches and provide better debugging.

**Implementation Steps**:

1. **Enhance loadSchema() Check**:

   ```typescript
   loadSchema: async (workspaceId: string) => {
     const { _currentWorkspaceId } = get();

     // Enhanced defensive check
     if (_currentWorkspaceId && _currentWorkspaceId !== workspaceId) {
       console.warn(
         "[SchemaStore] Workspace mismatch detected. " +
           `Current: ${_currentWorkspaceId}, Requested: ${workspaceId}. ` +
           "Clearing all schema state."
       );
       set({
         schema: null,
         selectedTableName: null,
         selectedTableDetails: null,
         expandedTables: new Set<string>(),
         searchQuery: "",
       });
     }

     set({
       _currentWorkspaceId: workspaceId,
       isLoading: true,
       error: null,
     });
     // ... rest of logic
   };
   ```

2. **Add Similar Check to selectTable()**:

   ```typescript
   selectTable: async (tableName: string, workspaceId: string) => {
     const { _currentWorkspaceId } = get();

     if (_currentWorkspaceId !== workspaceId) {
       console.error(
         "[SchemaStore] Cannot select table: workspace mismatch. " +
           `Current: ${_currentWorkspaceId}, Requested: ${workspaceId}`
       );
       return;
     }
     // ... rest of logic
   };
   ```

**Acceptance Criteria**:

- [ ] Enhanced warnings in console for workspace mismatches
- [ ] selectTable() validates workspace before loading
- [ ] No data leakage on rapid switches

**Verification**:

1. Load Workspace A
2. Quickly switch to Workspace B before A finishes loading
3. Check console for warning messages
4. Verify schema shows Workspace B data, not A

---

### Task 1.4: Enhance Chat Store Defensive Checks

**File**: `src/stores/chat-store.ts`
**Priority**: Medium
**Estimated Time**: 20 minutes
**Dependencies**: None

**Description**:
Add enhanced defensive checks to chat store to prevent loading wrong workspace's chat sessions.

**Implementation Steps**:

1. **Enhance loadSessions() Check**:

   ```typescript
   loadSessions: async (workspaceId: string) => {
     const { _currentWorkspaceId } = get();

     if (_currentWorkspaceId && _currentWorkspaceId !== workspaceId) {
       console.warn(
         "[ChatStore] Workspace mismatch detected. " +
           `Current: ${_currentWorkspaceId}, Requested: ${workspaceId}. ` +
           "Clearing active session."
       );
       set({ activeSession: null });
     }

     set({ _currentWorkspaceId: workspaceId });
     // ... rest of logic
   };
   ```

2. **Add Check to sendMessage()**:

   ```typescript
   sendMessage: async (workspaceId: string, message: string, model: string) => {
     const { _currentWorkspaceId, activeSession } = get();

     if (_currentWorkspaceId !== workspaceId) {
       console.error(
         "[ChatStore] Cannot send message: workspace mismatch. " +
           `Current: ${_currentWorkspaceId}, Requested: ${workspaceId}`
       );
       throw new Error("Workspace mismatch: cannot send message");
     }
     // ... rest of logic
   };
   ```

**Acceptance Criteria**:

- [ ] sendMessage() validates workspace
- [ ] Console warnings for mismatches
- [ ] Active session cleared on workspace switch

**Verification**:

1. Create chat session in Workspace A
2. Switch to Workspace B
3. Try to send message in Workspace B
4. Verify Workspace A session not affected
5. Switch back to Workspace A
6. Verify session intact

---

## Phase 2: Backend Fixes

### Task 2.1: Store Connection Config in CachedProvider

**File**: `src-tauri/src/database/connection_manager.rs`
**Priority**: High
**Estimated Time**: 45 minutes
**Dependencies**: None

**Description**:
Store the connection config in `CachedProvider` to enable comparison when retrieving cached providers.

**Implementation Steps**:

1. **Update CachedProvider Struct**:

   ```rust
   struct CachedProvider {
       provider: Arc<dyn DatabaseProvider>,
       config: ConnectionConfig,  // ADD THIS FIELD
       created_at: Instant,
       last_accessed: Instant,
   }
   ```

2. **Implement PartialEq for ConnectionConfig** (if not already):

   ```rust impl PartialEq for ConnectionConfig {
       fn eq(&self, other: &Self) -> bool {
           // Compare all relevant fields
           match (&self.database_type, &other.database_type) {
               (DatabaseType::SQLite(a), DatabaseType::SQLite(b)) => {
                   a.path == b.path
               }
               (DatabaseType::PostgreSQL(a), DatabaseType::PostgreSQL(b)) => {
                   a.host == b.host &&
                   a.port == b.port &&
                   a.database == b.database &&
                   a.user == b.user
                   // Note: password comparison omitted for security
               }
               (DatabaseType::MySQL(a), DatabaseType::MySQL(b)) => {
                   a.host == b.host &&
                   a.port == b.port &&
                   a.database == b.database &&
                   a.user == b.user
               }
               _ => false,
           }
       }
   }
   ```

3. **Update All CachedProvider Construction**:
   ```rust
   // In get_provider() when creating new provider:
   let cached = CachedProvider {
       provider: Arc::new(provider),
       config: config.clone(),  // ADD THIS
       created_at: Instant::now(),
       last_accessed: Instant::now(),
   };
   ```

**Acceptance Criteria**:

- [ ] `config` field added to `CachedProvider`
- [ ] `ConnectionConfig` implements `PartialEq`
- [ ] All construction sites updated
- [ ] Code compiles without errors
- [ ] No existing tests broken

**Verification**:

```bash
cd src-tauri
cargo test connection_manager
cargo build
```

---

### Task 2.2: Implement Config Comparison in get_provider()

**File**: `src-tauri/src/database/connection_manager.rs`
**Priority**: High
**Estimated Time**: 30 minutes
**Dependencies**: Task 2.1

**Description**:
Compare connection configs when returning cached providers. Invalidate cache if config has changed.

**Implementation Steps**:

1. **Update get_provider() Method**:

   ```rust
   pub async fn get_provider(
       &self,
       workspace_id: &str,
       config: ConnectionConfig,
   ) -> DbResult<Arc<dyn DatabaseProvider>> {
       let mut providers = self.providers.write().await;

       if let Some(cached) = providers.get_mut(workspace_id) {
           // NEW: Compare configs
           if cached.config != config {
               log::info!(
                   "Connection config changed for workspace {}. Invalidating cached provider.",
                   workspace_id
               );

               // Remove old provider (this will close SSH tunnel via Drop)
               providers.remove(workspace_id);

               // Fall through to create new provider
           } else {
               // Config unchanged, return cached provider
               cached.update_access();
               return Ok(cached.provider.clone());
           }
       }

       // Create new provider
       log::info!("Creating new provider for workspace {}", workspace_id);
       let provider = create_provider(&config).await?;

       let cached = CachedProvider {
           provider: Arc::new(provider),
           config: config.clone(),
           created_at: Instant::now(),
           last_accessed: Instant::now(),
       };

       providers.insert(workspace_id.to_string(), cached);
       Ok(providers[workspace_id].provider.clone())
   }
   ```

**Acceptance Criteria**:

- [ ] Config comparison before returning cached provider
- [ ] Old provider removed if config changed
- [ ] Logging for provider invalidation
- [ ] Code compiles
- [ ] Tests pass

**Verification**:

1. Create workspace with Database A
2. Connect and query
3. Update workspace to point to Database B
4. Connect and query
5. **CRITICAL**: Verify queries go to Database B, not A
6. Check logs for invalidation message

---

### Task 2.3: Invalidate Provider on Connection Update

**File**: `src-tauri/src/services/workspace.rs`
**Priority**: Medium
**Estimated Time**: 20 minutes
**Dependencies**: None

**Description**:
Explicitly remove provider from cache when workspace connection config is updated.

**Implementation Steps**:

1. **Locate update_connection() Method**:
   Find the method that updates workspace connection configuration.

2. **Add Provider Removal**:

   ```rust
   pub async fn update_connection(
       &self,
       workspace_id: &str,
       new_config: ConnectionConfig,
       connection_manager: Arc<ConnectionManager>,
   ) -> Result<()> {
       // Remove cached provider BEFORE updating workspace
       log::info!("Removing cached provider for workspace {} before config update", workspace_id);
       connection_manager.remove_provider(workspace_id).await;

       // Update workspace record
       // ... existing update logic

       Ok(())
   }
   ```

3. **Ensure remove_provider() Exists**:
   ```rust
   impl ConnectionManager {
       pub async fn remove_provider(&self, workspace_id: &str) {
           let mut providers = self.providers.write().await;
           if let Some(cached) = providers.remove(workspace_id) {
               log::info!("Removed provider for workspace {}", workspace_id);
               // Drop will close SSH tunnel if present
           }
       }
   }
   ```

**Acceptance Criteria**:

- [ ] `remove_provider()` called before config update
- [ ] Provider cache cleared on connection update
- [ ] SSH tunnels closed properly
- [ ] Logs show provider removal

**Verification**:

1. Connect to workspace
2. Update connection config
3. Verify old SSH tunnel closed
4. Verify new connection uses new config

---

## Phase 3: Testing

### Task 3.1: Add Unit Tests for Overview Store

**File**: `src/stores/__tests__/overview-store.test.ts` (NEW)
**Priority**: Medium
**Estimated Time**: 1 hour
**Dependencies**: Task 1.1, Task 1.2

**Test Cases**:

```typescript
import { create } from "zustand";
import { OverviewStore } from "../overview-store";

describe("OverviewStore", () => {
  beforeEach(() => {
    // Clear store before each test
  });

  test("clearOverview resets all state including _currentWorkspaceId", () => {
    const store = create<OverviewStore>((set, get) => ({
      overview: { tableCount: 10 },
      _currentWorkspaceId: "workspace-1",
      isLoading: false,
      // ... other fields
    }));

    store.getState().clearOverview();

    expect(store.getState().overview).toBeNull();
    expect(store.getState()._currentWorkspaceId).toBeNull();
  });

  test("loadOverview sets _currentWorkspaceId", async () => {
    const store = create<OverviewStore>();

    await store.getState().loadOverview("workspace-123");

    expect(store.getState()._currentWorkspaceId).toBe("workspace-123");
  });

  test("loadOverview clears state on workspace mismatch", async () => {
    const store = create<OverviewStore>();

    // Load workspace A
    await store.getState().loadOverview("workspace-A");
    expect(store.getState()._currentWorkspaceId).toBe("workspace-A");

    // Load workspace B with existing data
    await store.getState().loadOverview("workspace-B");

    // Should have cleared previous data
    expect(store.getState()._currentWorkspaceId).toBe("workspace-B");
  });
});
```

**Acceptance Criteria**:

- [ ] Test file created
- [ ] All tests pass
- [ ] Coverage >80%

**Verification**:

```bash
pnpm test overview-store
```

---

### Task 3.2: Add Unit Tests for ConnectionManager

**File**: `src-tauri/tests/connection_manager_test.rs` (NEW)
**Priority**: Medium
**Estimated Time**: 1.5 hours
**Dependencies**: Task 2.1, Task 2.2

**Test Cases**:

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::ConnectionConfig;

    #[tokio::test]
    async fn test_get_provider_caches_by_workspace_id() {
        let manager = ConnectionManager::new();
        let config = create_test_config();

        // First call should create provider
        let provider1 = manager.get_provider("ws-1", config.clone()).await.unwrap();
        let provider2 = manager.get_provider("ws-1", config.clone()).await.unwrap();

        // Should return same provider (Arc::ptr_eq)
        assert!(Arc::ptr_eq(&provider1, &provider2));
    }

    #[tokio::test]
    async fn test_get_provider_invalidates_on_config_change() {
        let manager = ConnectionManager::new();
        let config1 = create_postgres_config("server-a");
        let config2 = create_postgres_config("server-b");

        // Create provider with config1
        let provider1 = manager.get_provider("ws-1", config1).await.unwrap();

        // Update to config2
        let provider2 = manager.get_provider("ws-1", config2).await.unwrap();

        // Should return different provider
        assert!(!Arc::ptr_eq(&provider1, &provider2));
    }

    #[tokio::test]
    async fn test_remove_provider_clears_cache() {
        let manager = ConnectionManager::new();
        let config = create_test_config();

        manager.get_provider("ws-1", config).await.unwrap();
        manager.remove_provider("ws-1").await;

        // Should create new provider after removal
        let provider1 = manager.get_provider("ws-1", config).await.unwrap();
        let provider2 = manager.get_provider("ws-1", config).await.unwrap();
        assert!(Arc::ptr_eq(&provider1, &provider2));
    }
}
```

**Acceptance Criteria**:

- [ ] Test file created
- [ ] All tests pass
- [ ] Config comparison tested
- [ ] Cache invalidation tested

**Verification**:

```bash
cd src-tauri
cargo test connection_manager
```

---

### Task 3.3: Add Integration Test for Workspace Switching

**File**: `tests/workspace-switching.test.ts` (NEW)
**Priority**: High
**Estimated Time**: 2 hours
**Dependencies**: All Phase 1 tasks

**Test Cases**:

```typescript
import { test, expect } from "@playwright/test";

test.describe("Workspace Switching", () => {
  test("should clear overview when switching workspaces", async ({ page }) => {
    // Setup: Create two workspaces
    await page.goto("/");
    await createWorkspace(page, "Workspace A", "sqlite-a.db");
    await createWorkspace(page, "Workspace B", "sqlite-b.db");

    // Load Workspace A
    await switchToWorkspace(page, "Workspace A");
    const tableCountA = await getTableCount(page);
    expect(tableCountA).toBe(5);

    // Switch to Workspace B
    await switchToWorkspace(page, "Workspace B");
    const tableCountB = await getTableCount(page);
    expect(tableCountB).toBe(10); // NOT 5!

    // Switch back to Workspace A
    await switchToWorkspace(page, "Workspace A");
    const tableCountA2 = await getTableCount(page);
    expect(tableCountA2).toBe(5); // NOT 10!
  });

  test("should isolate chat sessions between workspaces", async ({ page }) => {
    await page.goto("/");

    // Create session in Workspace A
    await switchToWorkspace(page, "Workspace A");
    await createChatSession(page, "Session A");
    await expect(
      page.locator('[data-testid="chat-session-Session A"]')
    ).toBeVisible();

    // Switch to Workspace B
    await switchToWorkspace(page, "Workspace B");
    await expect(
      page.locator('[data-testid="chat-session-Session A"]')
    ).not.toBeVisible();

    // Create session in Workspace B
    await createChatSession(page, "Session B");
    await expect(
      page.locator('[data-testid="chat-session-Session B"]')
    ).toBeVisible();

    // Switch back to Workspace A
    await switchToWorkspace(page, "Workspace A");
    await expect(
      page.locator('[data-testid="chat-session-Session A"]')
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="chat-session-Session B"]')
    ).not.toBeVisible();
  });
});
```

**Acceptance Criteria**:

- [ ] Test file created
- [ ] All tests pass
- [ ] Tests cover overview, schema, chat isolation

**Verification**:

```bash
pnpm test:e2e workspace-switching
```

---

## Phase 4: Validation & Documentation

### Task 4.1: Manual Testing Checklist

**File**: `docs/workspace-switching-manual-testing.md` (NEW)
**Priority**: High
**Estimated Time**: 2 hours
**Dependencies**: All implementation tasks

**Setup**:

1. Create 3 test databases:
   - SQLite: 5 tables
   - PostgreSQL: 10 tables
   - MySQL: 15 tables

2. Create 3 workspaces pointing to each database

**Test Cases** (from analysis document):

- [ ] TC-WS-01: Basic Workspace Switch
- [ ] TC-WS-02: Schema Data Isolation
- [ ] TC-WS-03: Chat Session Isolation
- [ ] TC-WS-04: Overview Statistics
- [ ] TC-WS-05: Connection Config Update
- [ ] TC-WS-06: Rapid Workspace Switching

**Acceptance Criteria**:

- [ ] All test cases pass
- [ ] No data leakage observed
- [ ] No console errors
- [ ] Table counts accurate

---

### Task 4.2: Update Documentation

**Files**: Multiple
**Priority**: Medium
**Estimated Time**: 1 hour
**Dependencies**: All implementation tasks

**Documentation Updates**:

1. **README.md**: Add note about workspace switching fixes

2. **CHANGELOG.md**: Add entry for version with fixes:

   ```markdown
   ## [X.Y.Z] - 2025-01-XX

   ### Fixed

   - Overview statistics no longer persist when switching workspaces
   - Table counts now display correctly for each workspace
   - Connection providers properly invalidated when config changes
   ```

3. **docs/workspace-switching-analysis.md**: Update with completion status

**Acceptance Criteria**:

- [ ] README updated
- [ ] CHANGELOG updated
- [ ] Analysis document marked complete

---

## Task Dependencies

```
┌─────────────────────────────────────────────────────────────────────┐
│                         TASK DEPENDENCIES                          │
└─────────────────────────────────────────────────────────────────────┘

Phase 1: Frontend Fixes
┌───────────────┐     ┌───────────────┐     ┌───────────────┐
│ Task 1.1      │────▶│ Task 1.2      │     │ Task 1.3      │
│ Overview      │     │ Clear on      │     │ Schema        │
│ Tracking      │     │ Switch        │     │ Defensive     │
└───────────────┘     └───────────────┘     └───────────────┘
                                                         │
                                          ┌──────────────▼──────────────┐
                                          │ Task 1.4                     │
                                          │ Chat Defensive Checks        │
                                          └──────────────────────────────┘

Phase 2: Backend Fixes
┌───────────────┐     ┌───────────────┐     ┌───────────────┐
│ Task 2.1      │────▶│ Task 2.2      │     │ Task 2.3      │
│ Store Config  │     │ Config        │     │ Invalidate   │
│ in Cache      │     │ Comparison    │     │ on Update    │
└───────────────┘     └───────────────┘     └───────────────┘

Phase 3: Testing
┌─────────────────────────────────────────────────────────────────────┐
│ Task 3.1                 │ Task 3.2                 │ Task 3.3      │
│ Overview Unit Tests      │ ConnectionManager Tests │ Integration   │
│                          │                          │ Tests         │
│ Depends: 1.1, 1.2        │ Depends: 2.1, 2.2        │ Depends: All  │
└─────────────────────────────────────────────────────────────────────┘

Phase 4: Validation
┌─────────────────────────────────────────────────────────────────────┐
│ Task 4.1                 │ Task 4.2                                 │
│ Manual Testing           │ Documentation                            │
│                          │                                          │
│ Depends: All             │ Depends: All                             │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Summary

**Total Tasks**: 12
**Total Estimated Time**: 10-12 hours

**Critical Path**:

1. Task 1.1 → Task 1.2 (Fix overview leakage)
2. Task 2.1 → Task 2.2 (Fix backend provider cache)

**Parallel Work Opportunities**:

- Tasks 1.3 and 1.4 can be done in parallel
- Tasks 3.1, 3.2, 3.3 can be done in parallel after implementation

**Risk Areas**:

- Task 2.2: Config comparison logic - need thorough testing
- Task 3.3: Integration tests may uncover edge cases

**Success Metrics**:

- Zero data leakage between workspaces
- 100% test pass rate
- All manual test cases pass
- No regressions in existing functionality
