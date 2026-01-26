# Enterprise-Grade Caching Strategy Design

**Date**: 2025-01-26
**Status**: Designed, ready for implementation
**Scale**: Large (20+ databases, thousands of tables)

## Overview

Design a comprehensive caching strategy for dblens to support:

- **Fast app startup** - Schema re-fetches on every load are too slow
- **Offline capability** - Full read-only access without database connection
- **Multi-database scale** - Manage cache for 20+ workspaces without unlimited growth
- **Stale-while-revalidate** - Show cached data immediately, refresh in background

## Current State Analysis

### Existing Cache Architecture

| Component                | Type                    | Persistence          | Location         |
| ------------------------ | ----------------------- | -------------------- | ---------------- |
| **Schema Snapshot**      | SQLite table            | Yes                  | Backend (Diesel) |
| **AI Explanations**      | Two-tier (LRU + SQLite) | Yes                  | Backend          |
| **Frontend State**       | Zustand stores          | No (lost on refresh) | Frontend         |
| **Database Connections** | In-memory pool          | TTL-based (5 min)    | Backend          |
| **tauri-plugin-store**   | Installed               | Unused               | Available        |

### Key Limitations

1. **Frontend cache is ephemeral** - All Zustand stores lost on page refresh
2. **No stale-while-revalidate** - Frontend waits for backend response before showing data
3. **No persistent cache size limits** - SQLite tables can grow indefinitely
4. **No query result caching** - Repeated queries hit the database every time
5. **tauri-plugin-store unused** - Available but not leveraged for frontend persistence

## Architecture

### Three-Tier Hybrid Cache

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Frontend (Tauri + React)                     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌──────────────────┐        ┌──────────────────┐                  │
│  │ tauri-plugin-store│        │   Zustand Stores │                  │
│  │  (Persistent)    │◄───────┤   (In-Memory)    │                  │
│  │                  │        │                  │                  │
│  │ • Schema JSON    │        │ • Active session │                  │
│  │ • Recent queries │        │ • UI state       │                  │
│  │ • User prefs     │        │ • Derived data   │                  │
│  │ • Cache metadata │        │                  │                  │
│  └────────┬─────────┘        └──────────────────┘                  │
│           │                                                        │
└───────────┼────────────────────────────────────────────────────────┘
            │
            │ Tauri IPC
            │
┌───────────┼────────────────────────────────────────────────────────┐
│           │              Backend (Rust)                            │
├───────────┼────────────────────────────────────────────────────────┤
│           ▼                                                        │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │              Memory Cache (LRU)                              │ │
│  │  • Hot schema data                                           │ │
│  │  • AI explanations (recent)                                  │ │
│  │  • Query results (frequently accessed)                       │ │
│  └────────────────────┬─────────────────────────────────────────┘ │
│                       │                                            │
│  ┌────────────────────▼─────────────────────────────────────────┐ │
│  │              Persistent Cache (SQLite)                       │ │
│  │  • Schema snapshots with metadata                            │ │
│  │  • All AI explanations                                       │ │
│  │  • Query results (indexed)                                   │ │
│  │  • Cache version/timestamps                                  │ │
│  └────────────────────┬─────────────────────────────────────────┘ │
│                       │                                            │
│  ┌────────────────────▼─────────────────────────────────────────┐ │
│  │              Cache Management Layer                          │ │
│  │  • Size limits & eviction policies                           │ │
│  │  • TTL/Staleness tracking                                    │ │
│  │  • Invalidation coordination                                  │ │
│  │  • Offline mode detection                                    │ │
│  └──────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
```

## Data Structures

### Schema Cache

**Store key**: `schema:{workspace_id}`

```typescript
interface SchemaCacheEntry {
  workspaceId: string;
  fingerprint: string; // SHA-256 of schema structure
  cachedAt: number; // Timestamp
  schema: SchemaSnapshot;
  metadata: {
    tableCount: number;
    relationshipCount: number;
    databaseType: "sqlite" | "postgresql" | "mysql";
    lastConnectedAt?: number;
  };
}
```

### Query Result Cache (New)

**Store key**: `query:{workspace_id}:{hash(query)}`

```typescript
interface QueryCacheEntry {
  workspaceId: string;
  queryHash: string; // SHA-256 of normalized query
  query: string; // Original query (for display)
  cachedAt: number;
  ttl: number; // Time-to-live in seconds
  tablesReferenced: string[]; // For invalidation
  result: {
    columns: string[];
    rows: Array<Record<string, unknown>>;
    rowCount: number;
    executionTimeMs?: number;
  };
}
```

### AI Explanations Cache (Enhanced)

**Store key**: `explanation:{workspace_id}:{type}:{id}`

```typescript
interface ExplanationCacheEntry {
  workspaceId: string;
  type: "table" | "column" | "relationship" | "query";
  entityId: string; // e.g., "users" or "users.email"
  fingerprint: string; // Schema fingerprint when generated
  cachedAt: number;
  expiresAt: number; // Optional expiration
  data: {
    explanation: string;
    confidence: number;
    evidence?: string[];
    model: string;
  };
}
```

### Cache Metadata

**Store key**: `cache_metadata:{workspace_id}`

```typescript
interface CacheMetadata {
  workspaceId: string;
  schema: {
    lastFetch: number;
    lastFingerprint: string;
    isStale: boolean;
    sizeBytes: number;
  };
  queries: {
    totalCount: number;
    totalSizeBytes: number;
    oldestEntry: number;
  };
  explanations: {
    totalCount: number;
    totalSizeBytes: number;
    lastInvalidatedAt: number;
  };
  settings: {
    maxCacheSizeMB: number;
    maxQueryCacheSize: number;
    defaultQueryTTL: number;
    staleWhileRevalidate: boolean;
  };
}
```

## Cache Invalidation

### Multi-Level Strategy

```
┌─────────────────────────────────────────────────────────────────┐
│                    Invalidation Triggers                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐          │
│  │   Schema    │   │    Time     │   │   Manual    │          │
│  │   Change    │   │    Based    │   │   User      │          │
│  └──────┬──────┘   └──────┬──────┘   └──────┬──────┘          │
│         │                 │                 │                  │
│         └─────────────────┼─────────────────┘                  │
│                           │                                    │
│                           ▼                                    │
│  ┌────────────────────────────────────────────────────────┐   │
│  │              Invalidation Engine                       │   │
│  │  • Determine affected cache entries                    │   │
│  │  • Cascade invalidations (dependencies)                │   │
│  │  • Mark vs. delete (soft delete for recovery)          │   │
│  └────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### Schema Change Invalidation

```typescript
async function invalidateOnSchemaChange(
  workspaceId: string,
  oldFingerprint: string,
  newFingerprint: string,
  changedTables: string[]
) {
  // 1. Mark schema as stale (don't delete yet)
  await store.set(`schema:${workspaceId}:stale`, true);

  // 2. Invalidate explanations for CHANGED tables only
  for (const table of changedTables) {
    await store.delete(`explanation:${workspaceId}:table:${table}`);
    const colKeys = await store.keys(
      `explanation:${workspaceId}:column:${table}.*`
    );
    for (const key of colKeys) {
      await store.delete(key);
    }
  }

  // 3. Invalidate queries referencing changed tables
  const queryKeys = await store.keys(`query:${workspaceId}:*`);
  for (const key of queryKeys) {
    const entry = await store.get<QueryCacheEntry>(key);
    if (entry?.tablesReferenced.some((t) => changedTables.includes(t))) {
      await store.delete(key);
    }
  }
}
```

### Time-Based Eviction

```typescript
const CACHE_CONFIG = {
  schema: {
    staleAfter: 24 * 60 * 60 * 1000, // 24 hours
  },
  query: {
    defaultTTL: 60 * 60 * 1000, // 1 hour
    maxTTL: 24 * 60 * 60 * 1000, // 24 hours max
  },
  explanation: {
    expiresAfter: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
} as const;
```

## Stale-While-Revalidate

### Implementation Pattern

```typescript
async function loadSchemaWithSWR(workspaceId: string) {
  const cacheKey = `schema:${workspaceId}`;

  // 1. Check cache first (instant)
  const cached = await store.get<SchemaCacheEntry>(cacheKey);
  const isStale = cached
    ? await store.get<boolean>(`${cacheKey}:stale`)
    : false;

  if (cached) {
    // Return immediately, mark if stale
    setTimeout(() => {
      schemaStore.setSchema(cached.schema, isStale);
    }, 0);

    // 2. Revalidate in background
    if (
      isStale ||
      Date.now() - cached.cachedAt > CACHE_CONFIG.schema.staleAfter
    ) {
      revalidateSchemaInBackground(workspaceId, cacheKey);
    }

    return cached.schema;
  }

  // 3. No cache - fetch from backend
  return fetchSchemaFromBackend(workspaceId);
}
```

## Offline Mode

### Detection & State Management

```typescript
interface OfflineState {
  isOffline: boolean;
  workspaceConnectivity: Map<string, boolean>;
  lastOnlineAt: number;
  pendingChanges: string[];
}

async function checkWorkspaceConnectivity(
  workspaceId: string
): Promise<boolean> {
  try {
    await invoke("test_connection_command", { workspaceId });
    offlineStore.setWorkspaceOnline(workspaceId);
    return true;
  } catch {
    offlineStore.setWorkspaceOffline(workspaceId);
    return false;
  }
}
```

### Offline-Capable Schema Store

```typescript
loadSchema: async (workspaceId: string) => {
  set({ loading: true, error: null });

  // 1. Try backend first
  try {
    const schema = await invoke<SchemaSnapshot>('get_schema_metadata_command', {
      workspaceId,
    });

    set({
      schema,
      loading: false,
      isOffline: false,
      lastSchemaSource: 'backend' as const,
    });

    await store.set(`schema:${workspaceId}`, { /* ... */ });
    return;
  } catch (error) {
    // 2. Backend failed - try cache (offline mode)
    const cached = await store.get<SchemaCacheEntry>(`schema:${workspaceId}`);

    if (cached) {
      set({
        schema: cached.schema,
        loading: false,
        isOffline: true,
        lastSchemaSource: 'cache' as const,
        offlineNotice: 'Showing cached schema - database unavailable',
      });
      return;
    }

    // 3. No cache available
    set({
      loading: false,
      error: 'Database unavailable and no cached schema exists',
      isOffline: true,
    });
  }
},
```

### Offline Capabilities

**Available Offline:**

- Browse schema structure
- View cached AI explanations
- Read saved queries
- View table and column metadata

**Requires Connection:**

- Execute queries against database
- Refresh schema metadata
- Generate new AI explanations
- Save annotations to backend

## Performance Optimizations

### Cache Warming

```typescript
// Preload recent workspaces on app startup
async function warmCacheOnStartup() {
  const recentWorkspaces = await getRecentWorkspaces(5);

  for (const ws of recentWorkspaces) {
    const cached = await getCachedSchema(ws.id);
    if (cached) {
      workspaceStore.preloadWorkspace(ws.id, cached.schema);
    }
  }
}

// Prefetch related tables
async function prefetchRelatedTables(tableName: string) {
  const relationships = schemaStore.getRelationshipsForTable(tableName);
  for (const rel of relationships) {
    queueMicrotask(() => {
      explanationStore.preloadExplanation(rel.to_table);
    });
  }
}
```

### Compression

```rust
// Compress large schema snapshots before storing
use flate2::write::{GzEncoder, GzDecoder};
use flate2::Compression;

pub fn compress_schema(schema: &SchemaSnapshot) -> Result<Vec<u8>, String> {
    let json = serde_json::to_vec(schema).map_err(|e| e.to_string())?;

    if json.len() < 1024 {  // Only compress if > 1KB
        return Ok(json);
    }

    let mut encoder = GzEncoder::new(Vec::new(), Compression::fast());
    encoder.write_all(&json).map_err(|e| e.to_string())?;
    encoder.finish().map_err(|e| e.to_string())
}
```

## Implementation Roadmap

### Phase 1: Frontend Persistence (HIGH Priority)

| Effort    | Impact                 | Dependencies |
| --------- | ---------------------- | ------------ |
| 2-3 hours | High (instant startup) | None         |

**Files:**

- `src-tauri/src/lib.rs` - Register tauri-plugin-store
- `src-tauri/src/commands/store.rs` (NEW) - Store management commands
- `src/lib/store.ts` (NEW) - Frontend store wrapper
- `src/stores/schema-store.ts` - Integrate store persistence

### Phase 2: Stale-While-Revalidate (HIGH Priority)

| Effort    | Impact                 | Dependencies |
| --------- | ---------------------- | ------------ |
| 2-3 hours | High (perceived speed) | Phase 1      |

**Files:**

- `src/stores/schema-store.ts` - Add SWR pattern
- `src/stores/explanationStore.ts` - Add SWR pattern
- `src/components/CacheStatusIndicator.tsx` (NEW) - Visual staleness indicator

### Phase 3: Offline Mode UI (MEDIUM Priority)

| Effort    | Impact            | Dependencies |
| --------- | ----------------- | ------------ |
| 1-2 hours | High (user trust) | Phase 1, 2   |

**Files:**

- `src/components/OfflineBanner.tsx` (NEW) - Offline status banner
- `src/components/OfflineCapabilitiesDialog.tsx` (NEW) - Feature explanation

### Phase 4: Query Result Caching (MEDIUM Priority)

| Effort    | Impact              | Dependencies |
| --------- | ------------------- | ------------ |
| 4-6 hours | Medium (query perf) | None         |

**Files:**

- `src-tauri/src/database/query_cache.rs` (NEW) - Query cache implementation
- `src-tauri/src/commands/query.rs` (NEW) - Query commands with caching
- `src-tauri/src/lib.rs` - Register query commands

### Phase 5: Cache Size Management (MEDIUM Priority)

| Effort    | Impact                     | Dependencies |
| --------- | -------------------------- | ------------ |
| 3-4 hours | High (long-term stability) | Phase 1, 4   |

**Files:**

- `src-tauri/src/services/cache_manager.rs` (NEW) - Centralized cache management
- `src-tauri/src/commands/cache.rs` (NEW) - Cache management commands

### Phase 6: Advanced Features (LOW Priority)

| Effort    | Impact             | Dependencies |
| --------- | ------------------ | ------------ |
| 3-4 hours | Low (optimization) | All above    |

**Features:**

- Cache warming on startup
- Prefetch related tables
- Compression for large payloads

## Testing Strategy

### Unit Tests (Rust)

```rust
#[tokio::test]
async fn test_cache_invalidation_on_schema_change() {
    let manager = CacheManager::new(test_config());
    manager.put_schema("ws1", test_schema()).await;
    manager.invalidate_on_fingerprint_change("ws1", "old", "new").await;
    assert!(manager.get_schema("ws1").await.is_none());
}

#[tokio::test]
async fn test_query_cache_ttl_expiration() {
    let mut cache = QueryCache::new();
    cache.put("hash1", test_entry_with_ttl(1)).await;
    tokio::time::sleep(Duration::from_secs(2)).await;
    assert!(cache.get("hash1").await.is_none());
}

#[tokio::test]
async fn test_cache_size_enforcement() {
    let manager = CacheManager::new(CacheConfig {
        max_cache_size_mb: 1,
        ..Default::default()
    });

    // Fill cache beyond limit
    for i in 0..1000 {
        manager.put_query(&format!("query{}", i), large_query_result()).await;
    }

    manager.enforce_limits("ws1").await.unwrap();
    let metadata = manager.get_metadata("ws1").await.unwrap();
    assert!(metadata.total_size() <= 1024 * 1024);
}
```

### Integration Tests (TypeScript)

```typescript
test("schema persists across app restarts", async () => {
  const workspaceId = "test-ws-1";
  const schema = createMockSchema();

  await cacheSchema(workspaceId, schema, "fingerprint-1");
  await clearInMemoryState();

  const cached = await getCachedSchema(workspaceId);
  expect(cached).toBeDefined();
  expect(cached.schema).toEqual(schema);
});

test("stale-while-revalidate pattern", async () => {
  const workspaceId = "test-ws-2";
  await cacheSchema(workspaceId, mockSchema, "fp-1");
  await invalidateSchema(workspaceId);

  const cached = await getCachedSchema(workspaceId);
  expect(cached).toBeDefined();

  const stale = await isSchemaStale(workspaceId);
  expect(stale).toBe(true);
});

test("offline mode falls back to cache", async () => {
  const workspaceId = "test-ws-3";
  await cacheSchema(workspaceId, mockSchema, "fp-1");
  mockBackendOffline();

  const schema = await loadSchema(workspaceId);
  expect(schema).toEqual(mockSchema);
  expect(schemaStore.isOffline).toBe(true);
});
```

### Load Tests

```typescript
benchmark(
  "cache read: 1000 workspaces",
  async () => {
    for (let i = 0; i < 1000; i++) {
      await getCachedSchema(`ws-${i}`);
    }
  },
  { iterations: 10 }
);

benchmark(
  "cache write: large schema (1000 tables)",
  async () => {
    const largeSchema = createLargeSchema(1000);
    await cacheSchema("ws-large", largeSchema, "fp-large");
  },
  { iterations: 100 }
);
```

## Migration Strategy

### Gradual Migration Path

```rust
pub async fn migrate_to_v2_cache() -> Result<(), String> {
    let knowledge_store = KnowledgeStore::new(db_path()).await?;

    // Migrate existing explanations
    let old_explanations = knowledge_store.get_all_explanations().await?;

    for old_expl in old_explanations {
        let new_entry = ExplanationCacheEntry {
            workspace_id: old_expl.workspace_id.clone(),
            type: determine_explanation_type(&old_expl),
            entity_id: old_expl.entity_id.clone(),
            fingerprint: old_expl.fingerprint.clone(),
            cached_at: old_expl.created_at,
            expires_at: None,
            data: old_expl.data,
        };

        migrate_to_tauri_store(&new_entry).await?;
        knowledge_store.mark_migrated(old_expl.id).await?;
    }

    Ok(())
}
```

### Versioning

```typescript
interface CacheVersion {
  version: 2;
  migratedAt: number;
  legacyDataMigrated: boolean;
}

async function initializeCache() {
  const versionKey = "cache:version";
  const version = await store.get<CacheVersion>(versionKey);

  if (!version || version.version < 2) {
    await migrateToV2();
    await store.set(versionKey, {
      version: 2,
      migratedAt: Date.now(),
      legacyDataMigrated: true,
    });
  }
}
```

### Rollback Plan

```typescript
const CACHE_FLAGS = {
  useTauriStore: localStorage.getItem("FLAG_USE_TAURI_STORE") === "true",
  enableQueryCaching:
    localStorage.getItem("FLAG_ENABLE_QUERY_CACHE") === "true",
  enableOfflineMode: localStorage.getItem("FLAG_ENABLE_OFFLINE") === "true",
};

async function getSchemaWithFallback(workspaceId: string) {
  if (CACHE_FLAGS.useTauriStore) {
    try {
      return await getCachedSchema(workspaceId);
    } catch (error) {
      console.error("New cache failed, falling back:", error);
    }
  }

  return await invoke("get_schema_metadata_command", { workspaceId });
}
```

## Summary

**Implementation Order:**

| Phase                              | Priority | Effort    | Impact              |
| ---------------------------------- | -------- | --------- | ------------------- |
| 1. tauri-plugin-store Integration  | HIGH     | 2-3 hours | Instant startup     |
| 2. Stale-While-Revalidate Frontend | HIGH     | 2-3 hours | Perceived speed     |
| 3. Offline Mode UI                 | MEDIUM   | 1-2 hours | User trust          |
| 4. Query Result Caching            | MEDIUM   | 4-6 hours | Query performance   |
| 5. Cache Size Management           | MEDIUM   | 3-4 hours | Long-term stability |
| 6. Advanced Features               | LOW      | 3-4 hours | Optimization        |

**Quick Wins (Start Here):**

1. Add tauri-plugin-store for schema persistence → 2-3 hours
2. Implement stale-while-revalidate in schema store → 2-3 hours
3. Add offline banner component → 1 hour

**Total Effort:**

- MVP (Phases 1-3): 2-3 days
- Full implementation (all phases): 1-2 weeks

**Key Files to Create:**

- `src-tauri/src/commands/store.rs`
- `src/lib/store.ts`
- `src/components/OfflineBanner.tsx`
- `src-tauri/src/services/cache_manager.rs`
