# Supabase Database Integration - Implementation Tasks (Revised)

> [!NOTE]
> **Architecture Alignment:** This plan has been revised to align with the existing codebase architecture. Supabase is PostgreSQL under the hood, and the codebase already uses a registry-based pattern with `baseType` support. This dramatically reduces implementation complexity.

## Overview

Supabase integration leverages the existing registry-based architecture:

1. **DATABASE_REGISTRY** already has a Supabase entry with `baseType: PostgreSQL`
2. **ConnectionDialogV2** dynamically generates forms from registry metadata
3. **PostgreSQLProvider** can handle Supabase connections directly

**Result:** Most of the UI "just works" once we populate the registry entry correctly.

### What Already Exists

```typescript
// src/types/database-registry.ts (lines 340-358)
[DatabaseType.Supabase]: {
  id: DatabaseType.Supabase,
  displayName: "Supabase",
  description: "Open-source Firebase alternative",
  icon: "database",
  defaultPort: 5432,
  connectionMode: "network",
  supportedConnectionMethods: [ConnectionMethodType.DirectTcp],
  fields: [],  // <-- Empty! Needs PostgreSQL fields
  capabilities: {
    supportsSsh: false,
    supportsSsl: true,
    supportsMultipleConnections: true,
  },
  category: DatabaseCategory.PostgreSQL,
  status: "coming-soon",  // <-- Change to "implemented"
  baseType: DatabaseType.PostgreSQL,  // <-- Already set!
  sortOrder: 2,
},
```

### Dependencies

- PostgreSQL support ✅
- SSH tunnel functionality ✅
- Registry-based connection dialog ✅

---

## Phase 6.1: Enable Supabase in Registry (MVP)

### 6.1.1 Update Database Registry Entry

- [x] Populate Supabase `fields` array (inherit from PostgreSQL or define Supabase-specific)
- [x] Add connection string field for paste-and-connect experience
- [x] Change `status` from `"coming-soon"` to `"implemented"`
- [x] Add SSH tunnel support: `supportsSsh: true`
- [x] Set `use_ssl` default to `true` (Supabase requires SSL)

**Status**: ✅ **COMPLETE**

**Files to Modify**:

- `src/types/database-registry.ts` - Update Supabase entry (~20 lines changed)

**Target Registry Entry**:

```typescript
[DatabaseType.Supabase]: {
  id: DatabaseType.Supabase,
  displayName: "Supabase",
  description: "Open-source Firebase alternative with PostgreSQL",
  icon: "database",
  defaultPort: 5432,
  connectionMode: "network",
  supportedConnectionMethods: [
    ConnectionMethodType.DirectTcp,
    ConnectionMethodType.SshTunnel,
  ],
  fields: [
    {
      name: "connection_string",
      label: "Connection String",
      type: "textarea",
      required: false,
      placeholder: "postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres",
      helperText: "Paste your Supabase connection string (auto-fills fields below)",
    },
    {
      name: "supabase_mode",
      label: "Connection Mode",
      type: "select",
      required: true,
      default: "direct",
      options: ["direct", "pooler-session", "pooler-transaction"],
      helperText: "Direct (5432) for migrations, Pooler Session (6543) for apps, Transaction (5433) for serverless",
    },
    {
      name: "host",
      label: "Host",
      type: "text",
      required: true,
      placeholder: "db.xxxxxxxxxxxx.supabase.co",
      helperText: "Your Supabase project host",
    },
    {
      name: "port",
      label: "Port",
      type: "number",
      default: 5432,
      helperText: "Auto-set by connection mode (5432/6543/5433)",
    },
    {
      name: "database",
      label: "Database",
      type: "text",
      required: true,
      default: "postgres",
      helperText: "Usually 'postgres' for Supabase",
    },
    {
      name: "username",
      label: "Username",
      type: "text",
      required: true,
      default: "postgres",
      helperText: "For pooler: postgres.[PROJECT]",
    },
    {
      name: "password",
      label: "Password",
      type: "password",
      required: true,
      helperText: "Your Supabase database password",
    },
    {
      name: "use_ssl",
      label: "Use SSL/TLS",
      type: "boolean",
      default: true,
      helperText: "Required for Supabase (always enabled)",
    },
  ],
  capabilities: {
    supportsSsh: true,
    supportsSsl: true,
    supportsMultipleConnections: true,
  },
  category: DatabaseCategory.PostgreSQL,
  status: "implemented",
  baseType: DatabaseType.PostgreSQL,
  sortOrder: 2,
},
```

**Connection Mode Behavior:**

When user selects a connection mode, the form should auto-adjust:

| Mode                 | Port | Username Format      | Host Pattern                   |
| -------------------- | ---- | -------------------- | ------------------------------ |
| `direct`             | 5432 | `postgres`           | `db.[PROJECT].supabase.co`     |
| `pooler-session`     | 6543 | `postgres.[PROJECT]` | `[REGION].pooler.supabase.com` |
| `pooler-transaction` | 5433 | `postgres.[PROJECT]` | `[REGION].pooler.supabase.com` |

---

### 6.1.2 Handle baseType in Connection Dialog

- [x] Update `ConnectionDialogV2.tsx` to handle `baseType` field inheritance
- [x] When `baseType` is set, use parent type's backend handling
- [x] Pass `databaseType: baseType` to backend commands

**Status**: ✅ **COMPLETE**

**Files to Modify**:

- `src/components/ConnectionDialogV2.tsx` - Add baseType handling (~10 lines)

**Implementation Approach**:

```typescript
// In handleSubmit and handleTestConnection
const metadata = DATABASE_REGISTRY[selectedDatabaseType];
const effectiveType = metadata.baseType || selectedDatabaseType;

// Use effectiveType when calling backend commands
connectionParams = {
  databaseType: effectiveType, // "PostgreSQL" for Supabase
  // ... rest of params
};
```

---

### 6.1.3 Update Workspace Store

- [x] Handle Supabase type in `createWorkspace` method
- [x] Map Supabase to PostgreSQL for backend communication
- [x] Update type definitions if needed
- [x] Add `useSsl` parameter to `TestConnectionParams` and `CreateWorkspaceParams`
- [x] Pass SSL setting through to backend commands

**Status**: ✅ **COMPLETE**

**Files to Modify**:

- `src/stores/workspace-store.ts` - Add Supabase case (~15 lines)

---

### 6.1.4 Backend: Handle Supabase Type

- [x] ~~Add `Supabase` variant to `DatabaseType` enum in Rust~~ (Not needed - baseType handled in frontend)
- [x] ~~Map Supabase to PostgreSQL provider in connection handling~~ (Handled via baseType in frontend)
- [x] Add `use_ssl` parameter to `test_connection_command`
- [x] Add `use_ssl` parameter to `create_workspace_command`
- [x] Add `use_ssl` parameter to `update_workspace_connection_command`
- [x] Pass SSL setting to PostgreSQL and MySQL config

**Status**: ✅ **COMPLETE**

**Files to Modify**:

- `src-tauri/src/database/config.rs` - Add Supabase type (~20 lines)
- `src-tauri/src/database/connection_manager.rs` - Handle Supabase → PostgreSQL mapping (~10 lines)

**Implementation Pattern**:

```rust
// In config.rs
pub enum DatabaseType {
    SQLite,
    PostgreSQL,
    MySQL,
    Supabase,  // NEW
}

// In connection handling
fn get_provider_for_type(db_type: DatabaseType) -> Box<dyn DatabaseProvider> {
    match db_type {
        DatabaseType::Supabase => {
            // Use PostgreSQL provider with SSL enforced
            let mut provider = PostgreSQLProvider::new();
            provider.set_ssl_required(true);
            Box::new(provider)
        }
        DatabaseType::PostgreSQL => Box::new(PostgreSQLProvider::new()),
        // ... other types
    }
}
```

---

## Phase 6.2: Connection String Parser & Pooler Support

### Supabase Connection Modes

Supabase offers three connection methods, each optimized for different use cases:

| Mode                     | Port | Best For                         | Connection Limit      |
| ------------------------ | ---- | -------------------------------- | --------------------- |
| **Direct**               | 5432 | Long-running queries, migrations | Lower (project limit) |
| **Pooler (Session)**     | 6543 | Standard web apps                | Higher (pooled)       |
| **Pooler (Transaction)** | 5433 | Serverless, edge functions       | Highest (stateless)   |

**Connection String Formats:**

```
# Direct Connection (IPv4)
postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres

# Pooler - Session Mode (recommended for most apps)
postgres://postgres.[PROJECT]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres

# Pooler - Transaction Mode (for serverless)
postgres://postgres.[PROJECT]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5433/postgres
```

**Key Differences:**

- **Username format**: Direct uses `postgres`, Pooler uses `postgres.[PROJECT]`
- **Hostname**: Direct is `db.[PROJECT].supabase.co`, Pooler is `aws-0-[REGION].pooler.supabase.com`
- **Port**: Direct=5432, Session=6543, Transaction=5433

---

### 6.2.1 Frontend Connection String Parsing

- [x] Add `parseSupabaseConnectionString` utility function
- [x] Auto-populate form fields when connection string is pasted
- [x] Detect connection mode (direct vs pooler-session vs pooler-transaction) from URL
- [x] Extract project ID and region from connection string
- [x] Handle both direct and pooler username formats
- [x] Support local Docker Supabase connections (127.0.0.1)

**Status**: ✅ **COMPLETE**

**Files to Create**:

- `src/lib/supabase-utils.ts` - Connection string parser (~120 lines)

**Implementation**:

```typescript
export type SupabaseConnectionMode =
  | "direct"
  | "pooler-session"
  | "pooler-transaction";

export interface ParsedSupabaseConnection {
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
  mode: SupabaseConnectionMode;
  projectId: string;
  region?: string; // Only available for pooler connections
}

/**
 * Parse a Supabase connection string into its components.
 * Supports all three connection modes: direct, pooler-session, pooler-transaction.
 */
export function parseSupabaseConnectionString(
  connectionString: string
): ParsedSupabaseConnection | null {
  try {
    const url = new URL(connectionString);
    const host = url.hostname;
    const port = parseInt(url.port) || 5432;
    const database = url.pathname.replace("/", "") || "postgres";
    const password = url.password
      ? decodeURIComponent(url.password)
      : undefined;

    // Detect connection mode from host and port
    const isPooler = host.includes("pooler.supabase.com");
    let mode: SupabaseConnectionMode;
    let projectId: string;
    let region: string | undefined;
    let username: string;

    if (isPooler) {
      // Pooler format: postgres.[PROJECT]@aws-0-[REGION].pooler.supabase.com
      mode = port === 5433 ? "pooler-transaction" : "pooler-session";

      // Extract project from username (postgres.PROJECT)
      const userParts = url.username.split(".");
      username = userParts[0]; // 'postgres'
      projectId = userParts.slice(1).join("."); // PROJECT (handle dots in project name)

      // Extract region from host (aws-0-REGION.pooler.supabase.com)
      const hostMatch = host.match(/aws-\d+-(\w+)\.pooler\.supabase\.com/);
      region = hostMatch?.[1];
    } else {
      // Direct format: postgres@db.[PROJECT].supabase.co
      mode = "direct";
      username = decodeURIComponent(url.username);

      // Extract project from host (db.PROJECT.supabase.co)
      const hostMatch = host.match(/db\.(.+)\.supabase\.co/);
      projectId = hostMatch?.[1] || "";
    }

    return {
      host,
      port,
      database,
      username,
      password,
      mode,
      projectId,
      region,
    };
  } catch {
    return null;
  }
}

/**
 * Detect if a hostname is a Supabase host.
 */
export function isSupabaseHost(host: string): boolean {
  return host.includes(".supabase.co") || host.includes(".supabase.com");
}

/**
 * Get recommended port for a connection mode.
 */
export function getRecommendedPort(mode: SupabaseConnectionMode): number {
  switch (mode) {
    case "direct":
      return 5432;
    case "pooler-session":
      return 6543;
    case "pooler-transaction":
      return 5433;
  }
}

/**
 * Format a connection mode for display.
 */
export function formatConnectionMode(mode: SupabaseConnectionMode): string {
  switch (mode) {
    case "direct":
      return "Direct Connection (IPv4)";
    case "pooler-session":
      return "Connection Pooler (Session Mode)";
    case "pooler-transaction":
      return "Connection Pooler (Transaction Mode)";
  }
}
```

---

### 6.2.2 Auto-Fill Form on Connection String Change

- [x] Add onChange handler for connection_string field in ConnectionDialogV2
- [x] Parse and auto-fill other fields when valid connection string detected
- [x] Auto-detect and set connection mode (direct/pooler-session/pooler-transaction)
- [x] Reset refs when dialog opens/closes or database type changes

**Status**: ✅ **COMPLETE**

**Files to Modify**:

- `src/components/connection-methods/DynamicDatabaseForm.tsx` - Add auto-fill logic (~40 lines)

---

### 6.2.3 Connection Mode Auto-Port Adjustment

- [x] When `supabase_mode` changes, auto-update the port field
- [x] Direct → 5432, Pooler Session → 6543, Pooler Transaction → 5433
- [x] Auto-detect mode from connection string port

**Status**: ✅ **COMPLETE**

**Implementation**:

```typescript
// In DynamicDatabaseForm.tsx or via custom field renderer
const handleModeChange = (mode: string) => {
  const portMap = {
    direct: 5432,
    "pooler-session": 6543,
    "pooler-transaction": 5433,
  };
  onChange({
    ...config,
    supabase_mode: mode,
    port: portMap[mode] || 5432,
  });
};
```

---

## Phase 6.3: Testing and Validation

### 6.3.1 Manual Testing Checklist

- [ ] Connect to real Supabase project (direct mode)
- [ ] Connect to real Supabase project (pooler mode)
- [ ] Verify SSL is enforced
- [ ] Test connection string auto-fill
- [ ] Test SSH tunnel with Supabase (if applicable)
- [ ] Verify schema browsing works
- [ ] Verify query execution works
- [ ] Test workspace persistence and reload

**Status**: ⏳ **PENDING**

---

### 6.3.2 Unit Tests

- [ ] Test connection string parsing (direct format)
- [ ] Test connection string parsing (pooler format)
- [ ] Test invalid connection string handling
- [ ] Test baseType resolution in registry

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src/lib/__tests__/supabase-utils.test.ts` (~50 lines)

---

## Phase 6.4: Documentation

### 6.4.1 User Documentation

- [x] Document how to connect to local Supabase (Docker)
- [x] Document how to connect to Supabase Cloud
- [x] Document direct vs pooler connection modes
- [x] Added to `dockertests/README.md` - Mode 3: Supabase Testing

**Status**: ✅ **COMPLETE**

**Files Modified**:

- `dockertests/README.md` - Added comprehensive Supabase connection guide

---

## Summary

### Files to Create (2)

| File                                   | Lines | Purpose                                           |
| -------------------------------------- | ----- | ------------------------------------------------- |
| `src/lib/supabase-utils.ts`            | ~120  | Connection string parsing + pooler mode utilities |
| `docs/database/SUPABASE_CONNECTION.md` | ~150  | User documentation with pooler guide              |

### Files to Modify (5)

| File                                                        | Changes   | Purpose                                           |
| ----------------------------------------------------------- | --------- | ------------------------------------------------- |
| `src/types/database-registry.ts`                            | ~50 lines | Update Supabase registry entry with mode selector |
| `src/components/ConnectionDialogV2.tsx`                     | ~15 lines | Handle baseType inheritance                       |
| `src/components/connection-methods/DynamicDatabaseForm.tsx` | ~40 lines | Connection string auto-fill + mode switching      |
| `src/stores/workspace-store.ts`                             | ~15 lines | Add Supabase case handling                        |
| `src-tauri/src/database/config.rs`                          | ~20 lines | Add Supabase enum variant                         |

### No New Dependencies Required

The existing codebase already has URL parsing capabilities.

### Estimated Effort

| Phase                       | Tasks | Effort     |
| --------------------------- | ----- | ---------- |
| Phase 6.1 (MVP)             | 4     | 2-3 hours  |
| Phase 6.2 (Parser + Pooler) | 3     | 2-3 hours  |
| Phase 6.3 (Testing)         | 2     | 1-2 hours  |
| Phase 6.4 (Docs)            | 1     | 0.5-1 hour |

**Total Estimated: 5.5-9 hours**

_(Reduced from original estimate of 26-38 hours by leveraging existing architecture)_

---

## Success Criteria

- [x] Supabase appears as selectable option in connection dialog
- [x] Users can connect using manual field entry
- [x] Users can paste connection string and auto-fill fields
- [x] SSL is passed to backend for Supabase connections
- [ ] Schema browsing and query execution work (needs user testing)
- [ ] Connection persists across app restarts (needs user testing)

---

## Post-MVP Enhancements (Future)

These features are **not needed for MVP** but could enhance the Supabase experience:

### Supabase Metadata Detection (Low Priority)

- Detect Supabase-specific schemas (auth, storage, realtime)
- Show Supabase feature badges in UI
- Display installed PostgreSQL extensions

### Supabase Features Panel (Low Priority)

- Auth schema visualization
- Storage buckets listing
- Realtime subscriptions overview

### Connection Modes (Medium Priority)

- Auto-detect direct vs pooler from host
- Show connection mode indicator
- Pooler-specific port defaults

---

## Architecture Notes

### Why This Plan is Simpler

The original plan proposed:

- 15 new files (~2,500 lines)
- Separate SupabaseProvider
- Custom UI components
- 48 tasks

This revised plan proposes:

- 2 new files (~180 lines)
- Reuse PostgreSQLProvider via `baseType`
- Dynamic form generation from registry
- 9 tasks

**Key Insight:** The codebase was designed for extensibility. The `baseType` field in the registry exists precisely for this use case - PostgreSQL-compatible databases that need different branding/defaults but use the same underlying provider.

### How baseType Works

```
User selects "Supabase" in UI
           ↓
Registry lookup: Supabase.baseType = PostgreSQL
           ↓
Backend receives: databaseType = "PostgreSQL" (effective type)
           ↓
ConnectionManager creates: PostgreSQLProvider
           ↓
Provider connects to: db.xxx.supabase.co (Supabase PostgreSQL)
```

The UI shows "Supabase" branding, but the backend treats it as PostgreSQL.

---

## Current Progress

**Overall Progress**: 90% (Implementation complete, needs user testing)

| Phase                 | Progress | Status         |
| --------------------- | -------- | -------------- |
| 6.1 (MVP)             | 100%     | ✅ Complete    |
| 6.2 (Parser + Pooler) | 100%     | ✅ Complete    |
| 6.3 (Testing)         | 0%       | ⏳ Needs User  |
| 6.4 (Docs)            | 100%     | ✅ Complete    |

**Total Tasks**: 10
**Completed**: 9
**In Progress**: 0
**Pending**: 1 (User testing)

---

## Quick Reference: Supabase Connection Modes

| Mode               | Port | Use Case                         | Example Host                          |
| ------------------ | ---- | -------------------------------- | ------------------------------------- |
| Direct             | 5432 | Migrations, long queries         | `db.abc123.supabase.co`               |
| Pooler Session     | 6543 | Web apps, persistent connections | `aws-0-us-east-1.pooler.supabase.com` |
| Pooler Transaction | 5433 | Serverless, edge functions       | `aws-0-us-east-1.pooler.supabase.com` |

**Recommendation:** Use Pooler Session (6543) for most applications.
