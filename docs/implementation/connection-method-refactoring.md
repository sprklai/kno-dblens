# Connection Method Refactoring - Database-Agnostic Architecture

**Status:** In Progress
**Started:** 2025-01-28
**Owner:** Implementation Team
**Priority:** High

---

## Overview

This document tracks the implementation of a database-agnostic connection method architecture. The refactoring separates connection methods (how to reach the database) from database providers (how to speak the database protocol).

**Problem:** Current architecture tightly couples connection methods with database types, leading to code duplication and limited extensibility.

**Solution:** Implement a layered architecture where connection methods are abstract, reusable components independent of database types.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                  Application Layer                         │
│              (Commands, Frontend, etc.)                    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Connection Resolution Layer                    │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  struct ConnectionConfig {                          │   │
│  │      target: DatabaseTarget,    // What to connect  │   │
│  │      method: ConnectionMethod,  // How to reach it  │   │
│  │  }                                                   │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│           Connection Method Layer (NEW)                     │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  trait ConnectionMethod {                           │   │
│  │      async fn resolve(&self) -> ResolvedConnection; │   │
│  │      fn name(&self) -> String;                      │   │
│  │  }                                                   │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                              │
│  Implementations:                                           │
│  ├─ DirectTcpMethod                                        │
│  ├─ SshTunnelMethod                                        │
│  ├─ LocalFileMethod                                        │
│  └─ ConnectionPoolerMethod (future)                        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Database Provider Layer                        │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  trait DatabaseProvider {                           │   │
│  │      async fn connect_resolved(                     │   │
│  │          &mut self,                                 │   │
│  │          target: DatabaseTarget,                    │   │
│  │          connection: ResolvedConnection,            │   │
│  │      ) -> DbResult<()>;                             │   │
│  │  }                                                   │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                              │
│  Implementations:                                           │
│  ├─ SQLiteProvider (only LocalFileMethod)                 │
│  ├─ PostgreSQLProvider (any TCP-based method)             │
│  └─ MySQLProvider (any TCP-based method)                  │
└─────────────────────────────────────────────────────────────┘
```

---

## Implementation Phases

### Phase 1: Foundation (Non-Breaking) ✅ COMPLETE

**Goal:** Create new structures alongside existing ones without breaking changes.

**Status:** [7/7] Complete

- [x] 1.1 Create `src-tauri/src/database/methods/mod.rs` module
- [x] 1.2 Define `ConnectionEndpoint` enum
- [x] 1.3 Define `ResolvedConnection` struct
- [x] 1.4 Define `DatabaseTarget` struct
- [x] 1.5 Define new `ConnectionMethod` enum
- [x] 1.6 Define `ConnectionResolver` trait
- [x] 1.7 Add to `database/mod.rs` exports

**Files Created:**

- `src-tauri/src/database/methods/mod.rs`
- `src-tauri/src/database/methods/types.rs`
- `src-tauri/src/database/methods/trait_def.rs`

**Files Modified:**

- `src-tauri/src/database/mod.rs`

---

### Phase 2: Connection Method Implementations ✅ COMPLETE

**Goal:** Implement concrete connection methods.

**Status:** [5/5] Complete

- [x] 2.1 Implement `DirectTcpResolver`
- [x] 2.2 Implement `SshTunnelResolver` (migrated from `ssh.rs`)
- [x] 2.3 Implement `LocalFileResolver`
- [x] 2.4 Create `create_resolver()` factory function
- [x] 2.5 Add unit tests for each method

**Files Created:**

- `src-tauri/src/database/methods/direct_tcp.rs`
- `src-tauri/src/database/methods/ssh_tunnel.rs`
- `src-tauri/src/database/methods/local_file.rs`

---

### Phase 3: Provider Updates ✅ COMPLETE

**Goal:** Update providers to use new architecture.

**Status:** [6/6] Complete

- [x] 3.1 Add `connect_resolved()` to `DatabaseProvider` trait
- [x] 3.2 Keep legacy `connect()` with adapter implementation
- [x] 3.3 Update `PostgreSQLProvider`
- [x] 3.4 Update `MySQLProvider`
- [x] 3.5 Update `SQLiteProvider`
- [x] 3.6 Update `MockProvider` (for tests)

**File Changes:**

- `src-tauri/src/database/provider.rs` (modified)
- `src-tauri/src/database/providers/postgresql.rs` (modified)
- `src-tauri/src/database/providers/mysql.rs` (modified)
- `src-tauri/src/database/providers/sqlite.rs` (modified)
- `src-tauri/src/services/introspection.rs` (modified MockProvider)

**Implementation Notes:**

- Added `CleanupHandle` struct to solve `FnOnce` not being `Sync`
- Fixed MySQL pool creation (removed incorrect `.get_pool()` call)
- Added `:memory:` database handling for SQLite in-memory databases
- All 227 tests passing

---

### Phase 4: Configuration Migration ✅ COMPLETE

**Goal:** Add backward compatibility and migration support.

**Status:** [5/5] Complete

- [x] 4.1 Add conversion helper methods to `ConnectionConfig`
- [x] 4.2 Verify `ConnectionManager` works with both formats (already compatible via adapter)
- [x] 4.3 Add utility methods for connection introspection
- [x] 4.4 Verify Tauri commands work with existing format (no changes needed)
- [x] 4.5 Create migration guide

**Files Created:**

- `docs/guides/connection-migration.md`

**Files Modified:**

- `src-tauri/src/database/config.rs` (added `to_new_format()`, `connection_method_type()`, `uses_ssh_tunnel()`, `uses_ssl()` methods + 7 tests)

**Implementation Notes:**

- Backward compatibility is maintained through the default `connect()` implementation
- New helper methods make it easy to gradually migrate to the new format
- Migration guide provides examples and best practices

---

### Phase 5: Testing ✅ COMPLETE

**Goal:** Comprehensive test coverage.

**Status:** [5/5] Complete

- [x] 5.1 Unit tests for connection methods
- [x] 5.2 Unit tests for providers with new interface
- [x] 5.3 Integration tests for end-to-end connections (basic)
- [x] 5.4 Test backward compatibility (via config conversion tests)
- [x] 5.5 Test cleanup and resource management

**Test Results:**

- **Total:** 241 tests passing
- **Added:** 7 config conversion tests + 6 cleanup/resource management tests = 13 new tests

**Test Coverage:**

- Connection method resolvers (DirectTcp, SshTunnel, LocalFile)
- Provider `connect_resolved()` implementations
- Config conversion helpers
- Cleanup handle lifecycle
- Resource management (Arc sharing, idempotent cleanup)

**File Changes:**

- `src-tauri/src/database/methods/tests.rs` (new)
- Update existing test files

---

### Phase 6: Documentation

**Goal:** Update all documentation.

**Status:** [3/5] In Progress

- [ ] 6.1 Update `DATABASE_CONNECTION_METHODS.md`
- [ ] 6.2 Add architecture documentation
- [ ] 6.3 Add examples for new config format
- [x] 6.4 Update API documentation (in code comments)
- [x] 6.5 Create migration guide

**Files Created:**

- `docs/guides/connection-migration.md`

**File Changes:**

- `docs/database/DATABASE_CONNECTION_METHODS.md` (pending)
- `docs/architecture/connection-methods.md` (pending)

---

### Phase 7: Cleanup

**Goal:** Remove deprecated code after migration period.

**Status:** Not Started

- [ ] 7.1 Monitor production usage
- [ ] 7.2 Remove deprecated config structures
- [ ] 7.3 Remove adapter code
- [ ] 7.4 Final cleanup

---

## Core Data Structures

### ConnectionEndpoint

```rust
/// Connection endpoint after method resolution.
pub enum ConnectionEndpoint {
    /// TCP endpoint (for PostgreSQL, MySQL)
    Tcp { host: String, port: u16 },
    /// File path (for SQLite)
    File { path: PathBuf },
}
```

### ResolvedConnection

```rust
/// Represents a resolved connection ready for database protocol.
pub struct ResolvedConnection {
    /// The effective connection endpoint
    pub endpoint: ConnectionEndpoint,
    /// Cleanup callback (e.g., close SSH tunnel)
    pub cleanup: Option<CleanupCallback>,
}
```

### DatabaseTarget

```rust
/// Database target information (protocol-agnostic).
pub struct DatabaseTarget {
    pub database_type: DatabaseType,
    pub database: String,
    pub username: String,
    pub password: Option<String>,
    pub ssl_config: Option<SslConfig>,
}
```

### ConnectionMethod Enum

```rust
/// Connection method configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "method")]
pub enum ConnectionMethod {
    /// Direct TCP connection
    DirectTcp { host: String, port: u16 },

    /// Connection through SSH tunnel
    SshTunnel {
        bastion: SshConfig,
        target_host: String,
        target_port: u16,
    },

    /// Local file connection
    LocalFile { path: PathBuf, read_only: bool },

    /// Connection pooler URL (future)
    #[serde(rename = "connection_pooler")]
    ConnectionPoolerUrl { url: String },
}
```

### ConnectionMethod Trait

```rust
#[async_trait]
pub trait ConnectionMethod: Send + Sync {
    /// Resolve the connection method to a concrete endpoint.
    async fn resolve(&self) -> Result<ResolvedConnection, DbError>;

    /// Get a display name for this connection method.
    fn name(&self) -> String;

    /// Test if this method is available/configured.
    async fn is_available(&self) -> bool;
}
```

---

## Implementation Checklist

### Phase 1 Tasks

- [ ] Create `methods` module structure
- [ ] Implement `ConnectionEndpoint` enum
- [ ] Implement `ResolvedConnection` struct
- [ ] Implement `DatabaseTarget` struct
- [ ] Implement `ConnectionMethod` enum (config format)
- [ ] Implement `ConnectionMethod` trait
- [ ] Update module exports

### Phase 2 Tasks

- [ ] `DirectTcpMethod` implementation
- [ ] `SshTunnelMethod` implementation (migrate from ssh.rs)
- [ ] `LocalFileMethod` implementation
- [ ] `ConnectionMethodFactory` for creating methods from config
- [ ] Unit tests for all methods

### Phase 3 Tasks

- [x] Add `connect_resolved()` to `DatabaseProvider` trait
- [x] Implement legacy adapter in `connect()`
- [x] Update `PostgreSQLProvider::connect_resolved()`
- [x] Update `MySQLProvider::connect_resolved()`
- [x] Update `SQLiteProvider::connect_resolved()`
- [x] Update `MockProvider::connect_resolved()` (for tests)

### Phase 4 Tasks

- [x] Add `to_new_format()` helper to `ConnectionConfig`
- [x] Add connection introspection methods (`connection_method_type()`, `uses_ssh_tunnel()`, `uses_ssl()`)
- [x] Verify ConnectionManager compatibility
- [x] Create migration guide document
- [x] Add unit tests for config conversion (7 tests)

### Phase 5 Tasks

- [x] Unit tests for each connection method (15 tests total)
- [x] Provider unit tests with new interface
- [x] Integration tests for full connection flow
- [x] Backward compatibility tests (7 config conversion tests)
- [x] Cleanup and resource management tests (6 tests added)

### Phase 6 Tasks

- [ ] Update DATABASE_CONNECTION_METHODS.md
- [ ] Create architecture documentation
- [x] Create migration guide
- [ ] Add code examples
- [ ] Update rustdoc comments

---

## Progress Tracking

| Phase             | Status          | Complete | Total  | % Done  |
| ----------------- | --------------- | -------- | ------ | ------- |
| 1 - Foundation    | Complete        | 7        | 7      | 100%    |
| 2 - Methods       | Complete        | 5        | 5      | 100%    |
| 3 - Providers     | Complete        | 6        | 6      | 100%    |
| 4 - Migration     | Complete        | 5        | 5      | 100%    |
| 5 - Testing       | Complete        | 5        | 5      | 100%    |
| 6 - Documentation | In Progress     | 3        | 5      | 60%     |
| 7 - Cleanup       | Not Started     | 0        | 4      | 0%      |
| **Total**         | **In Progress** | **31**   | **37** | **84%** |

---

## Risks and Issues

### Known Risks

| Risk                          | Severity | Mitigation                      | Status |
| ----------------------------- | -------- | ------------------------------- | ------ |
| Breaking existing connections | High     | Backward compatibility adapters | Open   |
| Performance overhead          | Low      | Minimal indirection             | Open   |
| Testing complexity            | Medium   | Mock methods for unit tests     | Open   |

### Issues Found

_No issues logged yet._

---

## Related Documents

- [DATABASE_CONNECTION_METHODS.md](../database/DATABASE_CONNECTION_METHODS.md) - User-facing connection method documentation
- [connection-method-refactoring-plan.md](../memory/connection-method-refactoring-plan.md) - Detailed architectural plan

---

## Notes

- **2025-01-28:** Implementation started. Phase 1 (Foundation) in progress.
- **2025-01-28:** Phase 1 (Foundation) completed - 7/7 tasks, all types and traits defined.
- **2025-01-28:** Phase 2 (Connection Methods) completed - 5/5 tasks, all resolvers implemented.
- **2025-01-28:** Phase 3 (Provider Updates) completed - 6/6 tasks, all providers updated with `connect_resolved()`. All 227 tests passing.
- **2025-01-28:** Phase 4 (Configuration Migration) completed - 5/5 tasks. Added `to_new_format()` helper and utility methods to `ConnectionConfig`. Created migration guide. All 234 tests passing.
- **2025-01-28:** Phase 5 (Testing) completed - 5/5 tasks. Added 13 new tests (7 config conversion + 6 cleanup/resource management). All 241 tests passing.
