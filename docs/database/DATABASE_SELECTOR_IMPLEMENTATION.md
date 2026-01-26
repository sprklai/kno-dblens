# Database Selector Implementation Plan

Design and implementation plan for a database selector component inspired by Vercel AI SDK's model-selector, with maintainable database configuration stored in a centralized file.

---

## Overview

Create a searchable, keyboard-navigable command palette for selecting database types when creating new connections. The component will organize databases by category (PostgreSQL-family, MySQL-family, SQLite-family, etc.) and load configuration from a maintainable JSON file.

---

## Design Inspiration

### Vercel AI SDK Model-Selector Pattern

The model-selector component provides:

- Searchable command palette interface
- Fuzzy search filtering
- Grouped organization by provider
- Keyboard navigation (arrow keys, Enter, Escape)
- Empty state handling
- Built on `cmdk` library (CommandMenu)
- Accessible with proper ARIA attributes

### Adaptation for Databases

| Model Selector | Database Selector             |
| -------------- | ----------------------------- |
| AI Providers   | Database Categories           |
| AI Models      | Database Engines              |
| Model Names    | Database Names + Descriptions |
| Provider Logos | Database Icons/Logos          |
| Model Settings | Connection Parameters         |

---

## Architecture

### File Structure

```
src/
├── config/
│   └── databases.ts                    # Centralized database registry
├── components/
│   ├── database-selector/
│   │   ├── DatabaseSelector.tsx       # Main selector component
│   │   ├── DatabaseSelectorDialog.tsx # Command palette dialog
│   │   ├── DatabaseSelectorList.tsx   # Grouped list with search
│   │   ├── DatabaseSelectorGroup.tsx  # Category group (PostgreSQL-family)
│   │   ├── DatabaseSelectorItem.tsx   # Individual database option
│   │   ├── DatabaseSelectorInput.tsx  # Search input
│   │   ├── DatabaseSelectorEmpty.tsx  # Empty state
│   │   └── DatabaseBadge.tsx          # Effort/compatibility badge
│   └── ui/
│       └── command.tsx                # Base command component (cmdk)
├── types/
│   └── database-selector.ts           # TypeScript types
└── lib/
    └── database-registry.ts           # Registry utilities
```

---

## Database Registry Configuration

### Location: `src/config/databases.ts`

```typescript
import type {
  DatabaseConfig,
  DatabaseCategory,
} from "@/types/database-selector";

/**
 * Central registry of supported database engines
 *
 * To add a new database:
 * 1. Add entry to appropriate category array
 * 2. Add logo SVG to public/databases/logos/
 * 3. Update backend provider if needed (see docs/database/RELATIONAL_DATABASE_IMPLEMENTATION_POTENTIAL.md)
 */
export const DATABASE_REGISTRY: DatabaseCategory[] = [
  {
    id: "postgresql-family",
    label: "PostgreSQL Family",
    description: "Databases compatible with PostgreSQL wire protocol",
    databases: [
      {
        id: "postgresql",
        name: "PostgreSQL",
        description:
          "The world's most advanced open source relational database",
        icon: "postgresql",
        defaultPort: 5432,
        sshSupported: true,
        effort: "implemented",
        docsUrl: "https://www.postgresql.org/docs/",
        features: [
          "Full-text search",
          "JSON support",
          "Extensions",
          "ACID compliant",
        ],
      },
      {
        id: "cockroachdb",
        name: "CockroachDB",
        description:
          "Distributed SQL database built on PostgreSQL wire protocol",
        icon: "cockroachdb",
        defaultPort: 26257,
        sshSupported: true,
        effort: "minimal",
        docsUrl: "https://www.cockroachlabs.com/docs/",
        features: [
          "Automatic replication",
          "Fault tolerance",
          "Geo-partitioning",
        ],
      },
      {
        id: "timescaledb",
        name: "TimescaleDB",
        description: "PostgreSQL extension for time-series data",
        icon: "timescaledb",
        defaultPort: 5432,
        sshSupported: true,
        effort: "minimal",
        docsUrl: "https://docs.timescale.com/",
        features: ["Hypertables", "Compression", "Continuous aggregates"],
      },
      {
        id: "yugabytedb",
        name: "YugabyteDB",
        description: "Distributed SQL with PostgreSQL-compatible API (YSQL)",
        icon: "yugabytedb",
        defaultPort: 5432,
        sshSupported: true,
        effort: "minimal",
        docsUrl: "https://docs.yugabyte.com/",
        features: [
          "Multi-region",
          "PostgreSQL compatibility",
          "NoSQL features",
        ],
      },
      {
        id: "supabase",
        name: "Supabase",
        description: "Managed PostgreSQL with auth, storage, and real-time",
        icon: "supabase",
        defaultPort: 5432,
        sshSupported: true,
        effort: "implemented",
        hosting: "managed",
        docsUrl: "https://supabase.com/docs",
        features: ["Auth", "Storage", "Real-time", "Edge functions"],
      },
      {
        id: "neon",
        name: "Neon",
        description: "Serverless PostgreSQL with auto-scaling and branching",
        icon: "neon",
        defaultPort: 5432,
        sshSupported: true,
        effort: "implemented",
        hosting: "managed",
        docsUrl: "https://neon.tech/docs",
        features: ["Serverless", "Branching", "Auto-scaling"],
      },
    ],
  },
  {
    id: "mysql-family",
    label: "MySQL Family",
    description: "Databases compatible with MySQL wire protocol",
    databases: [
      {
        id: "mysql",
        name: "MySQL",
        description: "The world's most popular open source database",
        icon: "mysql",
        defaultPort: 3306,
        sshSupported: true,
        effort: "implemented",
        docsUrl: "https://dev.mysql.com/doc/",
        features: ["Replication", "Sharding", "JSON support"],
      },
      {
        id: "mariadb",
        name: "MariaDB",
        description: "Drop-in fork of MySQL with enhanced features",
        icon: "mariadb",
        defaultPort: 3306,
        sshSupported: true,
        effort: "trivial",
        docsUrl: "https://mariadb.com/kb/en/documentation/",
        features: [
          "Optimistic concurrency",
          "Extended analytics",
          "Compatibility",
        ],
      },
      {
        id: "planetscale",
        name: "PlanetScale",
        description: "Vitess-compatible MySQL database with branching",
        icon: "planetscale",
        defaultPort: 3306,
        sshSupported: true,
        effort: "implemented",
        hosting: "managed",
        docsUrl: "https://docs.planetscale.com/",
        features: ["Branching", "Sharding", "Vitess compatibility"],
      },
    ],
  },
  {
    id: "sqlite-family",
    label: "SQLite Family",
    description: "Embedded database engines for local analytics",
    databases: [
      {
        id: "sqlite",
        name: "SQLite",
        description: "Self-contained, serverless, zero-configuration database",
        icon: "sqlite",
        defaultPort: null,
        sshSupported: false,
        effort: "implemented",
        docsUrl: "https://www.sqlite.org/docs.html",
        features: ["Zero config", "Single file", "ACID compliant"],
      },
      {
        id: "duckdb",
        name: "DuckDB",
        description: "In-process analytical database for analytics",
        icon: "duckdb",
        defaultPort: null,
        sshSupported: false,
        effort: "low",
        docsUrl: "https://duckdb.org/docs/",
        features: [
          "Column-oriented",
          "Parquet/CSV support",
          "In-memory analytics",
        ],
      },
    ],
  },
  {
    id: "enterprise",
    label: "Enterprise",
    description: "Commercial enterprise database systems",
    databases: [
      {
        id: "sqlserver",
        name: "SQL Server",
        description: "Microsoft's enterprise relational database",
        icon: "sqlserver",
        defaultPort: 1433,
        sshSupported: false,
        effort: "moderate",
        docsUrl: "https://learn.microsoft.com/en-us/sql/",
        features: [
          "Stored procedures",
          "Linked servers",
          "Integration services",
        ],
      },
      {
        id: "oracle",
        name: "Oracle Database",
        description: "Enterprise relational database with PL/SQL",
        icon: "oracle",
        defaultPort: 1521,
        sshSupported: false,
        effort: "moderate",
        docsUrl: "https://docs.oracle.com/",
        features: ["PL/SQL", "Partitioning", "RAC", "Advanced security"],
      },
    ],
  },
  {
    id: "analytics",
    label: "Analytics",
    description: "Column-oriented and analytical databases",
    databases: [
      {
        id: "clickhouse",
        name: "ClickHouse",
        description: "Column-oriented database for real-time analytics",
        icon: "clickhouse",
        defaultPort: 8123,
        sshSupported: false,
        effort: "moderate",
        docsUrl: "https://clickhouse.com/docs",
        features: ["Column storage", "Real-time analytics", "Compression"],
      },
    ],
  },
];

/**
 * Helper to get database by ID
 */
export function getDatabaseById(id: string): DatabaseConfig | undefined {
  for (const category of DATABASE_REGISTRY) {
    const db = category.databases.find((d) => d.id === id);
    if (db) return db;
  }
  return undefined;
}

/**
 * Helper to get all implemented databases
 */
export function getImplementedDatabases(): DatabaseConfig[] {
  return DATABASE_REGISTRY.flatMap((cat) =>
    cat.databases.filter((db) => db.effort === "implemented")
  );
}

/**
 * Helper to get databases by hosting type
 */
export function getDatabasesByHosting(
  hosting: "managed" | "self-hosted"
): DatabaseConfig[] {
  return DATABASE_REGISTRY.flatMap((cat) =>
    cat.databases.filter((db) => !db.hosting || db.hosting === hosting)
  );
}
```

---

## Type Definitions

### Location: `src/types/database-selector.ts`

```typescript
/**
 * Effort level to implement a new database provider
 */
export type DatabaseEffort =
  | "implemented" // Already fully supported
  | "trivial" // 1-2 hours, shares existing driver
  | "minimal" // 4-8 hours, protocol compatible
  | "low" // 1-2 days, new driver needed
  | "moderate"; // 3-5 days, significant differences

/**
 * Hosting type
 */
export type DatabaseHosting = "managed" | "self-hosted";

/**
 * Individual database configuration
 */
export interface DatabaseConfig {
  id: string;
  name: string;
  description: string;
  icon: string;
  defaultPort: number | null;
  sshSupported: boolean;
  effort: DatabaseEffort;
  hosting?: DatabaseHosting;
  docsUrl: string;
  features: string[];
  // Optional connection template
  connectionTemplate?: {
    host?: string;
    database?: string;
    additionalFields?: Record<string, unknown>;
  };
}

/**
 * Category grouping for databases
 */
export interface DatabaseCategory {
  id: string;
  label: string;
  description: string;
  databases: DatabaseConfig[];
}

/**
 * Selection state
 */
export interface DatabaseSelection {
  database: DatabaseConfig;
  category: DatabaseCategory;
}
```

---

## Component Implementation

### 1. Base Command Component

**Location**: `src/components/ui/command.tsx`

Uses Base UI or implements `cmdk` (CommandMenu) pattern. Since the project uses Base UI, we'll create a wrapper following the same pattern.

```tsx
// Base command component following Base UI patterns
// Provides keyboard navigation, search filtering, and accessibility
```

### 2. DatabaseSelectorDialog Component

**Location**: `src/components/database-selector/DatabaseSelectorDialog.tsx`

```tsx
interface DatabaseSelectorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (database: DatabaseSelection) => void;
  filter?: (db: DatabaseConfig) => boolean;
  defaultValue?: string;
}

/**
 * Main dialog component
 * - Triggered by button or keyboard shortcut (Cmd+K)
 * - Contains search input, grouped list, empty state
 * - Manages selection state
 */
export function DatabaseSelectorDialog({
  open,
  onOpenChange,
  onSelect,
  filter,
  defaultValue,
}: DatabaseSelectorDialogProps) {
  const [search, setSearch] = useState("");
  const selectedId = useSelectedDatabaseId(defaultValue);

  const filteredCategories = useMemo(
    () => filterCategories(DATABASE_REGISTRY, search, filter),
    [search, filter]
  );

  const handleSelect = (
    database: DatabaseConfig,
    category: DatabaseCategory
  ) => {
    onSelect({ database, category });
    onOpenChange(false);
    setSearch("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 shadow-lg">
        <Command>
          <DatabaseSelectorInput
            value={search}
            onChange={setSearch}
            placeholder="Search databases..."
          />
          <DatabaseSelectorList
            categories={filteredCategories}
            selectedId={selectedId}
            onSelect={handleSelect}
            isEmpty={filteredCategories.length === 0}
          />
        </Command>
      </DialogContent>
    </Dialog>
  );
}
```

### 3. DatabaseSelectorTrigger Component

**Location**: `src/components/database-selector/DatabaseSelectorTrigger.tsx`

```tsx
interface DatabaseSelectorTriggerProps {
  database?: DatabaseConfig;
  onClick: () => void;
  disabled?: boolean;
}

/**
 * Button that opens the selector dialog
 * Shows current selection or placeholder
 */
export function DatabaseSelectorTrigger({
  database,
  onClick,
  disabled = false,
}: DatabaseSelectorTriggerProps) {
  return (
    <Button
      variant="outline"
      role="combobox"
      onClick={onClick}
      disabled={disabled}
      className="w-full justify-between"
    >
      <span className="flex items-center gap-2">
        {database ? (
          <>
            <DatabaseIcon name={database.icon} className="h-4 w-4" />
            <span>{database.name}</span>
          </>
        ) : (
          <span className="text-muted-foreground">Select database...</span>
        )}
      </span>
      <CaretSortIcon className="h-4 w-4 opacity-50" />
    </Button>
  );
}
```

### 4. DatabaseSelectorList Component

**Location**: `src/components/database-selector/DatabaseSelectorList.tsx`

```tsx
interface DatabaseSelectorListProps {
  categories: DatabaseCategory[];
  selectedId?: string;
  onSelect: (database: DatabaseConfig, category: DatabaseCategory) => void;
  isEmpty: boolean;
}

/**
 * Renders grouped list of databases
 * - Categories as collapsible groups
 * - Individual items with badges
 * - Keyboard navigation support
 */
export function DatabaseSelectorList({
  categories,
  selectedId,
  onSelect,
  isEmpty,
}: DatabaseSelectorListProps) {
  if (isEmpty) {
    return <DatabaseSelectorEmpty />;
  }

  return (
    <CommandList>
      <CommandGroup.Separator />
      {categories.map((category) => (
        <DatabaseSelectorGroup
          key={category.id}
          category={category}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </CommandList>
  );
}
```

### 5. DatabaseSelectorGroup Component

**Location**: `src/components/database-selector/DatabaseSelectorGroup.tsx`

```tsx
interface DatabaseSelectorGroupProps {
  category: DatabaseCategory;
  selectedId?: string;
  onSelect: (database: DatabaseConfig, category: DatabaseCategory) => void;
}

/**
 * Renders a category group with header and items
 */
export function DatabaseSelectorGroup({
  category,
  selectedId,
  onSelect,
}: DatabaseSelectorGroupProps) {
  return (
    <CommandGroup heading={category.label}>
      {category.databases.map((database) => (
        <DatabaseSelectorItem
          key={database.id}
          database={database}
          isSelected={database.id === selectedId}
          onSelect={() => onSelect(database, category)}
        />
      ))}
      <CommandSeparator />
    </CommandGroup>
  );
}
```

### 6. DatabaseSelectorItem Component

**Location**: `src/components/database-selector/DatabaseSelectorItem.tsx`

```tsx
interface DatabaseSelectorItemProps {
  database: DatabaseConfig;
  isSelected: boolean;
  onSelect: () => void;
}

/**
 * Individual database option with icon, name, description, and badges
 */
export function DatabaseSelectorItem({
  database,
  isSelected,
  onSelect,
}: DatabaseSelectorItemProps) {
  return (
    <CommandItem
      value={`${database.id} ${database.name} ${database.description}`}
      onSelect={onSelect}
      className="flex items-center gap-3"
    >
      <DatabaseIcon name={database.icon} className="h-5 w-5" />
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium">{database.name}</span>
          <DatabaseBadge effort={database.effort} />
          {database.sshSupported && (
            <Tooltip content="SSH tunnel supported">
              <Terminal className="h-3 w-3 text-muted-foreground" />
            </Tooltip>
          )}
        </div>
        <p className="text-sm text-muted-foreground line-clamp-1">
          {database.description}
        </p>
      </div>
      {isSelected && <CheckIcon className="h-4 w-4" />}
    </CommandItem>
  );
}
```

### 7. DatabaseBadge Component

**Location**: `src/components/database-selector/DatabaseBadge.tsx`

```tsx
interface DatabaseBadgeProps {
  effort: DatabaseEffort;
}

/**
 * Badge showing implementation effort level
 */
export function DatabaseBadge({ effort }: DatabaseBadgeProps) {
  const config = {
    implemented: { label: "Supported", variant: "default" as const },
    trivial: { label: "Easy", variant: "secondary" as const },
    minimal: { label: "Coming Soon", variant: "outline" as const },
    low: { label: "Planned", variant: "outline" as const },
    moderate: { label: "Planned", variant: "outline" as const },
  };

  const { label, variant } = config[effort];

  return (
    <Badge variant={variant} className="text-xs">
      {label}
    </Badge>
  );
}
```

---

## Integration with Connection Dialog

### Updated ConnectionDialogSimple.tsx

Replace the current tabs-based selector with the new command palette:

```tsx
// Before: Tabs with hardcoded options
<TabsList className="grid w-full grid-cols-3">
  <TabsTrigger value="SQLite">SQLite</TabsTrigger>
  <TabsTrigger value="PostgreSQL">PostgreSQL</TabsTrigger>
  <TabsTrigger value="MySQL">MySQL</TabsTrigger>
</TabsList>;

// After: Database selector command palette
const [selectorOpen, setSelectorOpen] = useState(false);
const [selectedDatabase, setSelectedDatabase] =
  useState<DatabaseSelection | null>(null);

<DatabaseSelector
  value={selectedDatabase}
  onChange={setSelectedDatabase}
  filter={(db) => db.effort === "implemented"}
  placeholder="Select database type..."
/>;

{
  selectedDatabase && (
    <ConnectionForm
      database={selectedDatabase.database}
      onSubmit={handleConnect}
    />
  );
}
```

---

## Dynamic Form Generation

### Location: `src/components/connection-form/ConnectionForm.tsx`

Generate form fields based on database configuration:

```tsx
interface ConnectionFormProps {
  database: DatabaseConfig;
  onSubmit: (config: ConnectionConfig) => void;
}

/**
 * Dynamically generates connection form based on database type
 */
export function ConnectionForm({ database, onSubmit }: ConnectionFormProps) {
  const methods = useForm({
    schema: createConnectionSchema(database),
    defaultValues: {
      workspaceName: "",
      host: database.defaultPort ? "localhost" : undefined,
      port: database.defaultPort,
      database: "",
      username: database.defaultPort ? "" : undefined,
      password: "",
      sshTunnel: false,
    },
  });

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)}>
        <FormField name="workspaceName">
          <FormLabel>Workspace Name</FormLabel>
          <FormControl as={Input} placeholder="My Database" />
        </FormField>

        {database.defaultPort && (
          <>
            <FormField name="host">
              <FormLabel>Host</FormLabel>
              <FormControl as={Input} placeholder="localhost" />
            </FormField>

            <FormField name="port">
              <FormLabel>Port</FormLabel>
              <FormControl as={Input} type="number" />
            </FormField>

            <FormField name="database">
              <FormLabel>Database Name</FormLabel>
              <FormControl as={Input} />
            </FormField>

            <FormField name="username">
              <FormLabel>Username</FormLabel>
              <FormControl as={Input} />
            </FormField>

            <FormField name="password">
              <FormLabel>Password</FormLabel>
              <FormControl as={Input} type="password" />
            </FormField>

            {database.sshSupported && <SshTunnelConfigField />}
          </>
        )}

        {!database.defaultPort && <SQLiteFilePicker />}

        <FormFooter>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit">Connect</Button>
        </FormFooter>
      </form>
    </FormProvider>
  );
}
```

---

## Icon System

### Location: `src/components/database-selector/DatabaseIcon.tsx`

```tsx
interface DatabaseIconProps {
  name: string;
  className?: string;
}

/**
 * Database icon component
 * - Falls back to generic database icon if not found
 * - Supports SVG paths from public/databases/logos/
 */
export function DatabaseIcon({ name, className }: DatabaseIconProps) {
  const Icon = ICON_REGISTRY[name] || DefaultDatabaseIcon;

  return <Icon className={className} />;
}

// Icon registry
const ICON_REGISTRY: Record<string, ForwardRefExoticComponent<IconProps>> = {
  postgresql: PostgreSQLIcon,
  mysql: MySQLIcon,
  sqlite: SQLiteIcon,
  cockroachdb: CockroachDBIcon,
  // ... add more as needed
};
```

---

## Phase Implementation

### Phase 1: Core Infrastructure (Days 1-2)

**Tasks:**

1. ✅ Create type definitions (`src/types/database-selector.ts`)
2. ✅ Create database registry (`src/config/databases.ts`)
3. ✅ Implement base command component (`src/components/ui/command.tsx`)
4. ✅ Create DatabaseIcon component with icon registry
5. ✅ Create DatabaseBadge component

**Deliverables:**

- Type-safe database configuration system
- Centralized, maintainable database list
- Icon system with fallback

### Phase 2: Selector Components (Days 3-4)

**Tasks:**

1. ✅ Implement DatabaseSelectorDialog
2. ✅ Implement DatabaseSelectorTrigger
3. ✅ Implement DatabaseSelectorList
4. ✅ Implement DatabaseSelectorGroup
5. ✅ Implement DatabaseSelectorItem
6. ✅ Implement DatabaseSelectorEmpty state
7. ✅ Implement DatabaseSelectorInput with search

**Deliverables:**

- Fully functional command palette
- Keyboard navigation (arrows, Enter, Escape)
- Fuzzy search filtering
- Empty state handling

### Phase 3: Integration (Days 5-6)

**Tasks:**

1. ✅ Update ConnectionDialogSimple to use new selector
2. ✅ Create dynamic form generator
3. ✅ Update workspace store to handle new database types
4. ✅ Update Tauri commands for new database connections
5. ✅ Add loading and error states

**Deliverables:**

- Replaced tabs-based UI with command palette
- Dynamic forms based on database type
- Full integration with existing workflow

### Phase 4: Polish & Testing (Days 7-8)

**Tasks:**

1. ✅ Add keyboard shortcut (Cmd+K / Ctrl+K)
2. ✅ Add tooltips for SSH and hosting badges
3. ✅ Test all implemented databases
4. ✅ Add analytics/telemetry for database selection
5. ✅ Accessibility audit with keyboard and screen reader
6. ✅ Performance optimization (large lists)

**Deliverables:**

- Production-ready component
- Full keyboard accessibility
- Comprehensive testing

---

## Dependencies

### Required Packages

```json
{
  "dependencies": {
    "cmdk": "^1.0.0", // Command menu component
    "fuse.js": "^7.0.0", // Fuzzy search (optional, cmdk has built-in)
    "zustand": "^4.5.0" // Already in use for state management
  }
}
```

**Note**: The project uses Base UI (@base-ui/react) instead of Radix UI. The command component should follow Base UI patterns similar to existing `Dialog` and `Tabs` components.

---

## Backend Considerations

### Tauri Commands Updates

**Location**: `src-tauri/src/commands/`

New database types require backend support:

```rust
// src-tauri/src/database/providers/
// - cockroachdb.rs (4-8 hours)
// - mariadb.rs (1-2 hours)
// - duckdb.rs (1-2 days)
// - sqlserver.rs (3-5 days)
// - oracle.rs (3-5 days)
// - clickhouse.rs (3-5 days)

// Update ConnectionConfig enum
pub enum ConnectionConfig {
    SQLite(SqliteConfig),
    PostgreSQL(PostgresConfig),
    MySQL(MysqlConfig),
    CockroachDB(PostgresConfig),  // Reuses PostgreSQL provider
    MariaDB(MysqlConfig),         // Reuses MySQL provider
    DuckDB(DuckDbConfig),
    // ... etc
}
```

See `docs/database/RELATIONAL_DATABASE_IMPLEMENTATION_POTENTIAL.md` for implementation effort details.

---

## Migration Strategy

### Backwards Compatibility

1. **Phase 1**: Deploy new selector alongside existing tabs
2. **Phase 2**: Add feature flag to toggle between old/new UI
3. **Phase 3**: Migrate existing workspaces to new format
4. **Phase 4**: Remove old tabs-based UI

### Data Migration

Existing workspace connections remain valid:

- `ConnectionConfig` type supports existing formats
- New selector adds options, doesn't remove existing
- No database migration needed

---

## Future Enhancements

### Short-term (After MVP)

1. **Recent Databases**: Show recently used databases at top
2. **Favorites**: Allow users to pin frequently used databases
3. **Connection Templates**: Save and reuse connection configurations
4. **Quick Actions**: "Connect to local Docker" shortcuts

### Long-term

1. **Database Detection**: Auto-detect database from connection string
2. **Import Connections**: Import from other tools (DBeaver, DataGrip)
3. **Connection Sharing**: Export/import connection configurations
4. **Plugin System**: Community can add new database types

---

## Testing Strategy

### Unit Tests

```typescript
// __tests__/database-selector.test.tsx
describe("DatabaseSelector", () => {
  it("filters databases by search query");
  it("groups databases by category");
  it("handles keyboard navigation");
  it("shows empty state when no results");
  it("selects database on Enter key");
});
```

### Integration Tests

```typescript
// __tests__/connection-dialog.test.tsx
describe("ConnectionDialog", () => {
  it("opens selector on trigger click");
  it("displays correct form for selected database");
  it("validates connection before creating workspace");
  it("shows SSH tunnel option when supported");
});
```

### E2E Tests

- Test full flow: Select database → Fill form → Connect
- Test all implemented database types
- Test error scenarios (invalid connection, SSH failure)

---

## Success Metrics

### User Experience

- **Reduced clicks**: From 3+ clicks (tabs) to 1 click + search
- **Discovery**: Users discover new database options (Supabase, Neon, etc.)
- **Speed**: Keyboard-only users can connect faster

### Maintainability

- **New database**: Add 1 entry to `databases.ts` config file
- **No UI changes**: Selector automatically includes new database
- **Type-safe**: TypeScript catches configuration errors

---

## References

- [Vercel AI SDK Model-Selector](https://ai-sdk.dev/elements/components/model-selector)
- [cmdk Documentation](https://cmdk.paco.me/)
- [Base UI Documentation](https://base-ui.com/)
- [Database Implementation Potential](./RELATIONAL_DATABASE_IMPLEMENTATION_POTENTIAL.md)
- [Current Connection Dialog](../../src/components/ConnectionDialogSimple.tsx)
- [Workspace Types](../../src/types/workspace.ts)
