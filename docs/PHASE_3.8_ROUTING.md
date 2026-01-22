# Phase 3.8: Routing

**Status**: ✅ **COMPLETE** (2026-01-21)

## Overview

Implemented TanStack Router-based routing system for the DBLens application, providing navigation between different views and workspace-specific pages.

## Routes Implemented

### 1. Root Route (`__root.tsx`)

**Purpose**: Layout wrapper for all routes

**Features**:

- Sidebar navigation
- Header with workspace switcher and connection status
- Error boundary for workspace components
- Outlet for child routes

**Components Used**:

- `Sidebar` - Main navigation
- `WorkspaceSwitcherSimple` - Workspace selection dropdown
- `ConnectionStatus` - Connection indicator with disconnect/new connection actions

---

### 2. Home Route (`/`)

**Purpose**: Landing page and connection entry point

**Features**:

- Auto-navigation to active workspace if connected
- Welcome screen with connection prompt
- New connection button
- Workspace count display

**Behavior**:

- If no workspaces exist: Shows "Connect Database" button
- If workspaces exist but none active: Shows workspace count and "New Connection" button
- If workspace is active and connected: Auto-navigates to `/workspace/:id`

**Components Used**:

- `ConnectionDialogSimple` - Database connection dialog

---

### 3. Workspace Route (`/workspace/:id`)

**Purpose**: Main workspace view with schema explorer

**Features**:

- Schema tree navigation (left panel)
- Table detail panel (right panel)
- Auto-loads schema on mount
- Connection status validation
- Workspace validation

**Behavior**:

- Redirects to `/` if workspace not found
- Shows loading state while connecting
- Shows disconnected state if connection lost
- Displays "Select a table" message when no table selected

**Components Used**:

- `SchemaTree` - Hierarchical schema navigation
- `TableDetailPanel` - Detailed table information

---

### 4. Table Detail Route (`/workspace/:id/table/:table`)

**Purpose**: Dedicated view for a specific table

**Features**:

- Deep-linkable table views
- Auto-loads schema and selects table
- Connection validation

**Behavior**:

- Redirects to `/` if workspace not found
- Loads schema and selects specified table on mount
- Shows error if table not found

**Components Used**:

- `TableDetailPanel` - Full-screen table details

---

### 5. Query Route (`/workspace/:id/query`)

**Purpose**: SQL query analysis and explanation

**Features**:

- SQL query input with syntax highlighting
- Query explanation view
- Query comparison view
- Toggle between explanation and comparison modes

**Behavior**:

- Validates workspace connection
- Maintains separate state for query explanation and comparison
- Supports query history (via QueryInput component)

**Components Used**:

- `QueryInput` - SQL editor with validation
- `QueryExplanationView` - Query structure and semantic explanation
- `QueryComparisonView` - Side-by-side query comparison

---

### 6. Onboarding Route (`/workspace/:id/onboarding`)

**Purpose**: Database onboarding documentation

**Features**:

- Auto-generated database overview
- Key entities identification
- Pattern detection
- Quick start guide
- Export to markdown

**Behavior**:

- Validates workspace connection
- Fetches onboarding data on mount
- Supports regeneration

**Components Used**:

- `OnboardingDashboard` - Full onboarding interface with tabs

---

### 7. Settings Route (`/settings`)

**Purpose**: Application settings and configuration

**Features**:

- Theme selection
- Sidebar preferences
- System tray settings
- Autostart configuration
- Logging preferences

**Components Used**:

- `SettingsSection` - Grouped settings
- `SettingRow` - Individual setting items

---

## Navigation Flow

```mermaid
graph TD
    A[/ Home] --> B{Has Active Workspace?}
    B -->|Yes| C[/workspace/:id]
    B -->|No| D[Show Connection Dialog]
    D --> C

    C --> E[/workspace/:id/table/:table]
    C --> F[/workspace/:id/query]
    C --> G[/workspace/:id/onboarding]

    H[/settings] --> A

    I[Disconnect] --> A
```

## State Management Integration

### Workspace Store

- `workspaces` - List of all workspaces
- `activeWorkspaceId` - Currently active workspace ID
- `connectionStatus` - Connection state (connected/disconnected/connecting)

### Schema Store

- `selectedTableName` - Currently selected table
- `loadSchema()` - Loads schema for workspace
- `selectTable()` - Selects a specific table

### Navigation Guards

All workspace routes validate:

1. Workspace exists
2. Workspace ID matches active workspace
3. Connection status is "connected"

If validation fails, routes redirect to `/` (home).

## URL Structure

```
/                                    # Home/landing page
/workspace/:id                       # Workspace schema explorer
/workspace/:id/table/:table          # Specific table view
/workspace/:id/query                 # Query understanding
/workspace/:id/onboarding            # Onboarding dashboard
/settings                            # Application settings
```

## Connection Status Integration

The `ConnectionStatus` component now includes:

- **Disconnected State**: Shows "New Connection" button
- **Connected State**: Shows disconnect button with workspace info
- **Dialog Integration**: Opens `ConnectionDialogSimple` for new connections

## Key Features

### Auto-Navigation

- Home route auto-navigates to active workspace when connected
- Workspace routes redirect to home when disconnected

### Deep Linking

- All routes support direct URL access
- Table-specific URLs enable sharing and bookmarking

### Error Handling

- Workspace not found → Redirect to home
- Connection lost → Show disconnected state
- Invalid table → Show error message

### Loading States

- Connecting → Show loading indicator
- Loading schema → Show loading message
- Fetching data → Component-level loading states

## Files Created

- `src/routes/workspace.$id.tsx` (80 lines)
- `src/routes/workspace.$id.table.$table.tsx` (55 lines)
- `src/routes/workspace.$id.query.tsx` (107 lines)
- `src/routes/workspace.$id.onboarding.tsx` (45 lines)

## Files Modified

- `src/routes/index.tsx` - Updated with connection dialog and auto-navigation
- `src/routes/__root.tsx` - Already existed with layout
- `src/components/ConnectionStatus.tsx` - Added "New Connection" button for disconnected state

## Dependencies

- `@tanstack/react-router` - Already installed
- `@tanstack/router-cli` - Already installed for route generation

## Testing Checklist

- [x] Home route shows connection dialog when no workspaces
- [x] Home route auto-navigates to active workspace
- [x] Workspace route loads schema on mount
- [x] Workspace route validates connection status
- [x] Table route deep-links to specific tables
- [x] Query route supports explanation and comparison
- [x] Onboarding route fetches data on mount
- [x] Settings route accessible from sidebar
- [x] Disconnect button navigates to home
- [x] New Connection button opens dialog

## Next Steps (Phase 4)

Phase 4 will implement the Tauri IPC commands that these routes depend on:

- `list_workspaces_command`
- `create_workspace_command`
- `switch_workspace_command`
- `delete_workspace_command`
- `test_connection_command`
- `disconnect_workspace_command`
- `get_schema_metadata_command`
- `get_table_details_command`
- `explain_table_command`
- `explain_column_command`
- `explain_relationship_command`
- `explain_query_command`
- `generate_onboarding_summary`

## Notes

- All routes use TanStack Router's file-based routing convention
- Route parameters use `$` prefix (e.g., `$id`, `$table`)
- Route generation is automatic via `tsr generate` command
- Routes are type-safe with TypeScript inference
