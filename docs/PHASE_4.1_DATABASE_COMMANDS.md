# Phase 4.1: Database Commands

**Status**: ✅ **COMPLETE** (2026-01-21)

## Overview

Phase 4.1 implements the Tauri IPC commands for database connection and workspace management. These commands provide the bridge between the React frontend and the Rust backend, enabling users to connect to SQLite databases, manage workspaces, and test connections.

## Commands Implemented

### 1. `create_workspace_command`

Creates a new workspace and connects to a SQLite database.

**Signature**:

```rust
#[tauri::command]
pub fn create_workspace_command(
    name: String,
    db_path: String,
    pool: State<'_, DbPool>,
) -> Result<WorkspaceResponse, String>
```

**Parameters**:

- `name`: Human-readable workspace name
- `db_path`: Absolute path to SQLite database file
- `pool`: Application database pool (managed state)

**Returns**: `WorkspaceResponse` containing:

- `id`: Unique workspace identifier (UUID)
- `name`: Workspace name
- `database_type`: "SQLite"
- `connection_config`: Connection configuration as JSON
- `created_at`: ISO 8601 timestamp
- `last_accessed`: ISO 8601 timestamp

**Behavior**:

- Creates workspace record in app database
- Configures SQLite connection with read-only mode enforced
- Validates database file exists and is accessible
- Performs initial schema introspection
- Stores schema snapshot with fingerprint

**Error Cases**:

- Database file not found
- Invalid SQLite database
- Permission denied
- Database already connected in another workspace

---

### 2. `list_workspaces_command`

Lists all available workspaces.

**Signature**:

```rust
#[tauri::command]
pub fn list_workspaces_command(
    pool: State<'_, DbPool>,
) -> Result<Vec<WorkspaceResponse>, String>
```

**Returns**: Array of `WorkspaceResponse` objects sorted by `last_accessed` (most recent first)

**Use Cases**:

- Populate workspace switcher dropdown
- Display recent connections
- Workspace selection on app startup

---

### 3. `switch_workspace_command`

Switches to a different workspace and updates last accessed timestamp.

**Signature**:

```rust
#[tauri::command]
pub fn switch_workspace_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<WorkspaceResponse, String>
```

**Parameters**:

- `workspace_id`: UUID of workspace to switch to

**Returns**: `WorkspaceResponse` for the selected workspace

**Behavior**:

- Updates `last_accessed` timestamp
- Returns workspace details for frontend state update
- Does not maintain persistent database connection (connections are created on-demand)

---

### 4. `delete_workspace_command`

Deletes a workspace and all associated data.

**Signature**:

```rust
#[tauri::command]
pub fn delete_workspace_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<(), String>
```

**Parameters**:

- `workspace_id`: UUID of workspace to delete

**Behavior**:

- Deletes workspace record
- Cascades to delete schema snapshots, explanations, and annotations
- Does not delete the actual SQLite database file (read-only operation)

**Safety**: Uses foreign key constraints to ensure complete cleanup

---

### 5. `test_connection_command`

Tests SQLite database connection without creating a workspace.

**Signature**:

```rust
#[tauri::command]
pub async fn test_connection_command(
    db_path: String
) -> Result<ConnectionTestResult, String>
```

**Parameters**:

- `db_path`: Absolute path to SQLite database file

**Returns**: `ConnectionTestResult` containing:

- `success`: Boolean indicating connection success
- `error`: Optional error message if connection failed
- `metadata`: Optional connection metadata if successful
  - `table_count`: Number of tables in database
  - `file_size`: Database file size in bytes

**Use Cases**:

- Validate database before workspace creation
- Display database info in connection dialog
- Pre-flight check for database accessibility

**Behavior**:

- Checks file existence
- Attempts SQLite connection
- Reads table count via schema introspection
- Returns detailed error messages for troubleshooting

---

### 6. `disconnect_workspace_command`

Disconnects from a workspace (currently a no-op).

**Signature**:

```rust
#[tauri::command]
pub fn disconnect_workspace_command(
    _workspace_id: String,
) -> Result<(), String>
```

**Note**: In the current architecture, database connections are created on-demand and not maintained persistently. This command is included for API completeness and future enhancements where persistent connections may be needed.

---

## Response Types

### WorkspaceResponse

```rust
pub struct WorkspaceResponse {
    pub id: String,
    pub name: String,
    pub database_type: String,
    pub connection_config: serde_json::Value,
    pub created_at: String,
    pub last_accessed: String,
}
```

### ConnectionTestResult

```rust
pub struct ConnectionTestResult {
    pub success: bool,
    pub error: Option<String>,
    pub metadata: Option<ConnectionMetadata>,
}

pub struct ConnectionMetadata {
    pub table_count: usize,
    pub file_size: u64,
}
```

---

## Frontend Integration

### TypeScript Usage Example

```typescript
import { invoke } from "@tauri-apps/api/core";

// Create workspace
const workspace = await invoke<WorkspaceResponse>("create_workspace_command", {
  name: "My Database",
  dbPath: "/path/to/database.db",
});

// List workspaces
const workspaces = await invoke<WorkspaceResponse[]>("list_workspaces_command");

// Switch workspace
const activeWorkspace = await invoke<WorkspaceResponse>(
  "switch_workspace_command",
  {
    workspaceId: "uuid-here",
  }
);

// Test connection
const testResult = await invoke<ConnectionTestResult>(
  "test_connection_command",
  {
    dbPath: "/path/to/database.db",
  }
);

// Delete workspace
await invoke("delete_workspace_command", {
  workspaceId: "uuid-here",
});
```

---

## Security Features

### Read-Only Enforcement

All SQLite connections are configured with `read_only: true`:

```rust
let config = ConnectionConfig::SQLite(SQLiteConfig {
    path: PathBuf::from(db_path),
    read_only: true, // Always read-only for safety
});
```

This is enforced at the SQLite provider level using `PRAGMA query_only = ON`.

### Credential Storage

Database paths are stored in the app database, but sensitive credentials (if needed for future PostgreSQL/MySQL support) are stored in the OS keychain via the `CredentialStore` service.

### Error Handling

All commands return `Result<T, String>` with user-friendly error messages:

- File system errors (not found, permission denied)
- Database errors (invalid format, corruption)
- Workspace errors (not found, already exists)

---

## File Structure

**Files Created**:

- `src-tauri/src/commands/workspace.rs` - All workspace commands (186 lines)

**Files Modified**:

- `src-tauri/src/lib.rs` - Command registration in invoke handler

---

## Testing

### Manual Testing

1. **Create Workspace**:
   - Valid SQLite file → Success
   - Non-existent file → Error with clear message
   - Invalid file format → Error with clear message

2. **List Workspaces**:
   - Empty list on first run
   - Sorted by last accessed

3. **Switch Workspace**:
   - Updates last accessed timestamp
   - Returns workspace details

4. **Delete Workspace**:
   - Removes workspace and all associated data
   - Does not delete database file

5. **Test Connection**:
   - Returns table count and file size
   - Handles errors gracefully

### Integration with Frontend

All commands are integrated with the Zustand workspace store:

- `src/stores/workspace-store.ts`

---

## Dependencies

No new dependencies required. Uses existing:

- `tauri` - IPC command framework
- `serde` - Serialization
- `diesel` - App database access

---

## Future Enhancements

1. **PostgreSQL/MySQL Support**:
   - Add connection string validation
   - SSH tunnel support
   - Connection pooling for remote databases

2. **Connection Health Monitoring**:
   - Periodic connection health checks
   - Automatic reconnection on failure
   - Connection timeout handling

3. **Workspace Import/Export**:
   - Export workspace configuration
   - Import workspace from file
   - Share workspace configurations

---

## Related Documentation

- [Phase 1.5: Workspace Management](PHASE_1.5_WORKSPACE_MANAGEMENT.md)
- [Phase 1.7: Credential Store](PHASE_1.7_CREDENTIAL_STORE.md)
- [Phase 4.2: Schema Commands](PHASE_4.2_SCHEMA_COMMANDS.md)
