# ConnectionDialogV2 - Database-Agnostic Connection Dialog

**Status:** Implemented
**Last Updated:** 2026-01-29
**Related:** [Frontend Database-Agnostic Design](../architecture/frontend-database-agnostic-design.md), [Connection Method Refactoring](../implementation/connection-method-refactoring.md)

---

## Overview

`ConnectionDialogV2` is a database-agnostic connection dialog that uses the registry architecture to provide future-proof support for new database types. When a new database type is added to the registry, it automatically appears in this dialog without any UI code changes.

### Key Features

- **Database Type Selector** - Card-based selection showing all registered databases
- **Connection Method Selector** - Shows available connection methods for network databases
- **Dynamic Database Form** - Form fields generated automatically from registry metadata
- **SSH Tunnel Configuration** - Reusable SSH tunnel form for remote databases
- **Connection Testing** - Test connection before creating workspace
- **Future-Proof** - New databases appear automatically when added to registry

---

## Architecture

### Component Structure

```
src/components/
├── ConnectionDialogV2.tsx           # Main dialog component
└── connection-methods/              # Reusable connection method components
    ├── index.ts                    # Exports all components
    ├── DatabaseTypeSelector.tsx    # Card-based database selection
    ├── ConnectionMethodSelector.tsx # Connection method selection
    ├── DynamicDatabaseForm.tsx     # Dynamic form from registry metadata
    └── SshTunnelConfig.tsx         # Reusable SSH tunnel configuration
```

### Type System

```typescript
// Database types from registry
export enum DatabaseType {
  SQLite = "SQLite",
  PostgreSQL = "PostgreSQL",
  MySQL = "MySQL",
}

// Connection methods (how to reach the database)
export enum ConnectionMethodType {
  DirectTcp = "DirectTcp", // Direct TCP connection
  SshTunnel = "SshTunnel", // SSH tunnel to bastion host
  LocalFile = "LocalFile", // Local file access (SQLite only)
}

// Connection field types supported by the dynamic form
export type ConnectionFieldType =
  | "text" // Text input
  | "number" // Number input with port defaults
  | "password" // Password field (keyring storage)
  | "boolean" // Toggle switch
  | "file" // File picker dialog
  | "select" // Dropdown with options
  | "textarea"; // Multi-line text input
```

### Database Registry

Each database type in the registry defines:

```typescript
export interface DatabaseTypeMetadata {
  id: DatabaseType; // Unique identifier
  displayName: string; // Human-readable name
  description: string; // Short description
  icon: string; // Icon name (lucide-react)
  defaultPort: number; // Default TCP port
  connectionMode: "file" | "network"; // File or network
  supportedConnectionMethods: ConnectionMethodType[]; // Available methods
  fields: ConnectionField[]; // Form field definitions
  capabilities: DatabaseCapabilities; // SSH/SSL support
}
```

---

## Component Details

### ConnectionDialogV2

Main dialog component that orchestrates the connection workflow.

**File:** `src/components/ConnectionDialogV2.tsx`

**State Management:**

| State                      | Type                           | Purpose                         |
| -------------------------- | ------------------------------ | ------------------------------- |
| `workspaceName`            | `string`                       | Name for the new workspace      |
| `selectedDatabaseType`     | `DatabaseType`                 | Currently selected database     |
| `databaseConfig`           | `Record<string, unknown>`      | Database-specific configuration |
| `selectedConnectionMethod` | `ConnectionMethodType`         | How to connect to database      |
| `sshConfig`                | `SshConfig \| undefined`       | SSH tunnel configuration        |
| `isTestingConnection`      | `boolean`                      | Connection test in progress     |
| `testResult`               | `{ success, message } \| null` | Test connection result          |
| `isSubmitting`             | `boolean`                      | Workspace creation in progress  |
| `errors`                   | `Record<string, string>`       | Form validation errors          |

**Key Methods:**

- `handleDatabaseTypeChange()` - Updates available connection methods when database changes
- `handleConnectionMethodChange()` - Shows/hides SSH tunnel form
- `handleTestConnection()` - Tests connection before saving
- `handleConnect()` - Creates workspace with connection
- `validateForm()` - Validates required fields

### DatabaseTypeSelector

Card-based selection for database types.

**File:** `src/components/connection-methods/DatabaseTypeSelector.tsx`

**Features:**

- Grid layout with database cards
- Shows icon, name, and description
- Highlights selected database
- Filters by capability (file vs network)

### ConnectionMethodSelector

Shows available connection methods for the selected database.

**File:** `src/components/connection-methods/ConnectionMethodSelector.tsx`

**Features:**

- Radio button selection
- Shows method name and description
- Only appears for network databases
- Automatically selects default method

### DynamicDatabaseForm

Generates form fields from registry metadata.

**File:** `src/components/connection-methods/DynamicDatabaseForm.tsx`

**Features:**

- Renders fields based on database type
- Supports all field types (text, number, password, boolean, file, select)
- Applies validation rules from registry
- Shows helper text for each field

**Field Rendering:**

| Field Type | Component                 | Example                  |
| ---------- | ------------------------- | ------------------------ |
| `text`     | `<Input>`                 | Host, Database, Username |
| `number`   | `<Input type="number">`   | Port                     |
| `password` | `<Input type="password">` | Password (keyring)       |
| `boolean`  | `<Switch>`                | Use SSL/TLS              |
| `file`     | File picker dialog        | SQLite database file     |
| `select`   | `<Select>`                | Auth mechanism (future)  |

### SshTunnelConfig

Reusable SSH tunnel configuration form.

**File:** `src/components/connection-methods/SshTunnelConfig.tsx`

**Features:**

- Bastion host configuration (host, port, username)
- Authentication type (Password/Private Key)
- Target host and port configuration
- Reusable across PostgreSQL, MySQL, and future databases

---

## Connection Workflow

### User Flow

```
┌──────────────────────────────────────────────────────────────────┐
│ Step 1: Select Database Type                                    │
│ ┌─────────┐  ┌──────────────┐  ┌──────────┐                    │
│ │ SQLite  │  │ PostgreSQL  │  │  MySQL   │                    │
│ │ Local   │  │ Enterprise  │  │ Popular  │                    │
│ └─────────┘  └──────────────┘  └──────────┘                    │
└──────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│ Step 2: Configure Database                                      │
│ ┌────────────────────────────────────────────────────────────┐   │
│ │ Host:         [____________]                     *        │   │
│ │ Port:         [5432______]                              │   │
│ │ Database:     [____________]                     *        │   │
│ │ Username:     [____________]                     *        │   │
│ │ Password:     [____________]                              │   │
│ │ Use SSL/TLS: [Toggle_____]                              │   │
│ └────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│ Step 3: Choose Connection Method (Network databases only)       │
│ ◉ Direct TCP      - Direct connection to database              │
│ ○ SSH Tunnel      - Connect via bastion host                   │
└──────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│ Step 4: Configure Connection Method (if SSH Tunnel selected)   │
│ ┌────────────────────────────────────────────────────────────┐   │
│ │ SSH Host:     [bastion.example.com]            *          │   │
│ │ SSH Port:     [22____________]                              │   │
│ │ SSH Username: [admin__________]                *          │   │
│ │ Target Host:  [db.internal____]                *          │   │
│ │ Target Port:  [5432__________]                             │   │
│ └────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│ Step 5: Review & Connect                                        │
│ ┌────────────────────────────────────────────────────────────┐   │
│ │ Workspace: [My PostgreSQL DB____________]          *        │   │
│ │                                                              │   │
│ │ [Test Connection]  [Connect]  [Cancel]                       │   │
│ └────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
```

### Configuration Structure

The final configuration sent to the backend:

```typescript
interface DatabaseConnectionConfig {
  databaseType: DatabaseType;
  database: DatabaseSpecificConfig;
  connectionMethod: ConnectionMethodConfig;
}

// Example: PostgreSQL with SSH Tunnel
{
  databaseType: DatabaseType.PostgreSQL,
  database: {
    PostgreSQL: {
      host: "localhost",
      port: 5432,
      database: "mydb",
      username: "user",
      password: "stored-in-keyring",
      useSsl: true,
    },
  },
  connectionMethod: {
    method: ConnectionMethodType.SshTunnel,
    config: {
      bastion: {
        host: "bastion.example.com",
        port: 22,
        username: "admin",
        auth: { type: "Password" },
      },
      targetHost: "db.internal",
      targetPort: 5432,
    },
  },
}
```

---

## Adding a New Database Type

With ConnectionDialogV2, adding a new database type is straightforward:

### Frontend Changes

1. **Add to `DatabaseType` enum** (`src/types/database-registry.ts`):

```typescript
export enum DatabaseType {
  SQLite = "SQLite",
  PostgreSQL = "PostgreSQL",
  MySQL = "MySQL",
  MongoDB = "MongoDB", // ← Add this
}
```

2. **Add registry entry** (`src/types/database-registry.ts`):

```typescript
export const DATABASE_REGISTRY: Record<DatabaseType, DatabaseTypeMetadata> = {
  // ... existing databases
  [DatabaseType.MongoDB]: {
    id: DatabaseType.MongoDB,
    displayName: "MongoDB",
    description: "NoSQL document database",
    icon: "database",
    defaultPort: 27017,
    connectionMode: "network",
    supportedConnectionMethods: [
      ConnectionMethodType.DirectTcp,
      ConnectionMethodType.SshTunnel,
    ],
    fields: [
      {
        name: "host",
        label: "Host",
        type: "text",
        required: true,
        placeholder: "localhost",
        helperText: "Database server hostname or IP address",
      },
      {
        name: "port",
        label: "Port",
        type: "number",
        default: 27017,
        helperText: "Database server port",
      },
      {
        name: "database",
        label: "Database",
        type: "text",
        required: true,
        helperText: "Name of the database to connect to",
      },
      {
        name: "username",
        label: "Username",
        type: "text",
        required: true,
        helperText: "Database user name",
      },
      {
        name: "password",
        label: "Password",
        type: "password",
        required: false,
        helperText: "Database password (stored in keyring)",
      },
      {
        name: "authDatabase",
        label: "Auth Database",
        type: "text",
        helperText: "Authentication database (usually 'admin')",
      },
      {
        name: "authMechanism",
        label: "Auth Mechanism",
        type: "select",
        options: ["SCRAM-SHA-256", "SCRAM-SHA-1", "MONGODB-X509"],
        helperText: "MongoDB authentication mechanism",
      },
    ],
    capabilities: {
      supportsSsh: true,
      supportsSsl: true,
      supportsMultipleConnections: true,
    },
  },
};
```

3. **Update store types** (`src/types/workspace.ts`):

```typescript
export interface DatabaseSpecificConfig {
  SQLite?: { path: string; readOnly?: boolean };
  PostgreSQL?: {
    /* ... */
  };
  MySQL?: {
    /* ... */
  };
  MongoDB?: {
    // ← Add this
    host?: string;
    port?: number;
    database: string;
    username: string;
    password?: string;
    authDatabase?: string;
    authMechanism?: string;
  };
}
```

### Backend Changes

4. **Implement provider** (`src-tauri/src/database/providers/mongodb.rs`):

```rust
pub struct MongoDBProvider;

#[async_trait]
impl DatabaseProvider for MongoDBProvider {
    async fn connect_resolved(
        &mut self,
        target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()> {
        // MongoDB-specific connection logic
    }
    // ... implement other trait methods
}
```

5. **Register provider** (`src-tauri/src/database/mod.rs`):

```rust
pub fn create_provider(db_type: &DatabaseType) -> Box<dyn DatabaseProvider> {
    match db_type {
        DatabaseType::SQLite => Box::new(SQLiteProvider::new()),
        DatabaseType::PostgreSQL => Box::new(PostgreSQLProvider::new()),
        DatabaseType::MySQL => Box::new(MySQLProvider::new()),
        DatabaseType::MongoDB => Box::new(MongoDBProvider::new()),  // ← Add this
    }
}
```

**Result:** MongoDB immediately appears in ConnectionDialogV2 with:

- Card in database type selector
- Dynamic form with all defined fields
- SSH tunnel support
- Connection testing
- No UI code changes beyond registry entry

---

## Integration

### Usage in Routes

**File:** `src/routes/index.tsx`

```typescript
import { ConnectionDialogV2 } from "@/components/ConnectionDialogV2";

export function Route() {
  const [isConnectionDialogOpen, setIsConnectionDialogOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setIsConnectionDialogOpen(true)}>
        Connect Database
      </Button>

      <ConnectionDialogV2
        open={isConnectionDialogOpen}
        onOpenChange={setIsConnectionDialogOpen}
      />
    </>
  );
}
```

### Store Integration

The dialog uses `useWorkspaceStore()` for:

- `createWorkspace()` - Creates workspace with connection
- `testConnection()` - Tests database connection
- `testSshConnection()` - Tests SSH tunnel

---

## Security

### Credential Storage

- **Passwords** are stored in the OS keyring via Tauri's secure storage
- **SSH keys** are stored in the keyring with appropriate metadata
- **Never** stored in plain text in the workspace config

### SSH Tunnel Security

- SSH credentials stored separately from database credentials
- Supports both password and private key authentication
- Tunnel is established before database connection
- Automatic cleanup on connection failure

---

## Related Documentation

- [Database Registry](../../src/types/database-registry.ts) - Type definitions
- [Connection Methods](../../src/types/connection-methods.ts) - Connection method types
- [Frontend Architecture](../architecture/frontend-database-agnostic-design.md) - Design overview
- [Connection Method Refactoring](../implementation/connection-method-refactoring.md) - Implementation details
- [Database Connection Methods](../database/DATABASE_CONNECTION_METHODS.md) - Backend integration

---

## Future Enhancements

### Planned Features

1. **Connection Pooler Support** - PgBouncer, ProxySQL integration
2. **Cloud Proxy Support** - AWS RDS Proxy, Azure Private Link
3. **Saved Connections** - Reuse connection configurations
4. **Connection Templates** - Pre-configured connection profiles
5. **Bulk Import** - Import multiple connections from config

### Extensibility

The architecture supports adding new:

- **Database types** - Add to registry
- **Connection methods** - Add enum variant and implement component
- **Field types** - Extend `ConnectionFieldType` and add renderer
- **Authentication methods** - Extend SSH config with new auth types

---

## Troubleshooting

### Common Issues

**Issue:** Connection test fails but credentials are correct

- **Solution:** Check if SSH tunnel is needed for remote databases
- **Solution:** Verify firewall rules allow outbound connections

**Issue:** SSH tunnel test succeeds but database connection fails

- **Solution:** Check target host and port are correct
- **Solution:** Verify database allows connections from bastion host

**Issue:** New database type not appearing in dialog

- **Solution:** Ensure registry entry has all required fields
- **Solution:** Check database type is added to enum
- **Solution:** Verify component is exported from index

---

## Summary

ConnectionDialogV2 provides a modern, database-agnostic connection experience that:

- **Adapts automatically** to new database types via registry
- **Separates concerns** between database type and connection method
- **Reuses components** across all database types
- **Future-proofs** the application for database expansion
- **Maintains security** with keyring credential storage

Adding a new database type is now a **configuration task** rather than a **development task**.
