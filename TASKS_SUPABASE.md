# Supabase Database Integration - Implementation Tasks

> [!NOTE]
> **What is Supabase?** Supabase is an open-source Firebase alternative that provides PostgreSQL hosting, authentication, real-time subscriptions, and storage. Under the hood, Supabase uses PostgreSQL, so SSH tunnel integration leverages existing PostgreSQL provider support.

## Overview

Supabase integration adds specialized support for Supabase-hosted PostgreSQL databases with SSH tunneling capabilities. This enables secure, direct database access to Supabase instances for development, administration, and schema comprehension.

### Why SSH Tunneling for Supabase

1. **Enhanced Security**: Bypass public internet exposure by tunneling through SSH
2. **Corporate Firewalls**: Access Supabase instances in environments with restricted egress
3. **Compliance Requirements**: Meet organizational security policies requiring encrypted tunnels
4. **Local Development**: Work with remote Supabase databases as if they were local
5. **Bastion Hosts**: Access Supabase through jump servers in secure networks

### Dependencies

- Requires Phase 1 (Backend Infrastructure) ✅
- Requires Phase 2 (AI Integration) ✅
- Requires Phase 3 (Frontend UI) ✅
- Requires SSH tunnel functionality (Phases 1-3 from planssh.md) ✅
- Can be done in parallel with Phase 4 (MySQL Support)

---

## Phase 6.1: Supabase Connection String Parser

### 6.1.1 Core Parser Implementation

- [ ] Design `SupabaseConfig` struct
- [ ] Design `SupabaseConnectionMode` enum (Direct, Pooler, PoolerTransaction)
- [ ] Implement `from_connection_string()` method
- [ ] Implement connection string validation
- [ ] Implement `to_postgres_config()` conversion
- [ ] Add project ID extraction logic
- [ ] Add region detection from connection string
- [ ] Implement connection mode detection

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/src/database/supabase.rs` - Core Supabase types and parser (~400 lines)

**Files to Modify**:

- `src-tauri/src/database/mod.rs` - Add supabase module export
- `src-tauri/Cargo.toml` - Add url parsing dependencies if needed

---

### 6.1.2 Connection String Format Support

- [ ] Support direct connection format: `postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres`
- [ ] Support pooler connection format: `postgres://postgres.[PROJECT]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres`
- [ ] Support standard PostgreSQL format with Supabase host
- [ ] Handle connection string variations
- [ ] Add error handling for invalid formats

**Status**: ⏳ **PENDING**

**Connection String Formats**:

```rust
// Format 1: Direct connection
postgresql://postgres:PASSWORD@db.PROJECT.supabase.co:5432/postgres

// Format 2: Pooler connection
postgres://postgres.PROJECT:PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres

// Format 3: Pooler transaction mode
postgres://postgres.PROJECT:PASSWORD@aws-0-REGION.pooler.supabase.com:5433/postgres
```

---

### 6.1.3 Unit Tests

- [ ] Test direct connection string parsing
- [ ] Test pooler connection string parsing
- [ ] Test project ID extraction
- [ ] Test region extraction
- [ ] Test connection mode detection
- [ ] Test invalid connection string handling
- [ ] Test password extraction
- [ ] Test to_postgres_config() conversion

**Status**: ⏳ **PENDING**

**Tests Expected**: 8-10 tests

---

## Phase 6.2: Supabase Provider Extension

### 6.2.1 Provider Implementation

- [ ] Design `SupabaseProvider` struct
- [ ] Implement `new()` constructor
- [ ] Implement `connect_with_supabase_config()` method
- [ ] Add SSH tunnel integration for Supabase
- [ ] Implement SSL enforcement (Supabase requires SSL)
- [ ] Add connection info resolution (direct vs pooler)
- [ ] Store Supabase configuration in provider state

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/src/database/providers/supabase.rs` - Supabase provider implementation (~500 lines)

**Files to Modify**:

- `src-tauri/src/database/providers/mod.rs` - Add supabase module export
- `src-tauri/src/database/config.rs` - Add SupabaseConfig if needed

---

### 6.2.2 Supabase Metadata Detection

- [ ] Implement `get_supabase_metadata()` method
- [ ] Implement `check_schema_exists()` helper
- [ ] Implement `get_installed_extensions()` method
- [ ] Detect auth schema (auth.users, auth.identities)
- [ ] Detect storage schema (storage.buckets, storage.objects)
- [ ] Detect functions schema (functions.deployments)
- [ ] Detect real-time subscriptions
- [ ] Identify Supabase-specific extensions (pgcrypto, pgjwt, etc.)

**Status**: ⏳ **PENDING**

**Supabase Schemas to Detect**:

```sql
-- Auth schema
auth.users
auth.identities
auth.refresh_tokens
auth.sessions

-- Storage schema
storage.buckets
storage.objects
storage.migrations

-- Functions schema
functions.deployments
functions.logs

-- Real-time
realtime.subscription
```

---

### 6.2.3 Supabase Functions Enumeration

- [ ] Query `pg_proc` for Supabase functions
- [ ] Detect `auth.uid()` function
- [ ] Detect `auth.email()` function
- [ ] Detect `storage.filename()` function
- [ ] Detect `net.http_get()` function
- [ ] Return structured function metadata

**Status**: ⏳ **PENDING**

---

### 6.2.4 Unit Tests

- [ ] Test provider connection with direct mode
- [ ] Test provider connection with pooler mode
- [ ] Test provider connection with SSH tunnel
- [ ] Test SSL enforcement
- [ ] Test Supabase metadata detection
- [ ] Test auth schema detection
- [ ] Test storage schema detection
- [ ] Test functions schema detection
- [ ] Test extensions enumeration

**Status**: ⏳ **PENDING**

**Tests Expected**: 9-12 tests

---

## Phase 6.3: Supabase UI Integration

### 6.3.1 TypeScript Types

- [ ] Define `SshAuthPassword` interface
- [ ] Define `SshAuthPrivateKey` interface
- [ ] Define `SshAuth` discriminated union
- [ ] Define `SshConfig` interface
- [ ] Define `SupabaseConfig` interface
- [ ] Define `SupabaseConnectionMode` type
- [ ] Update `ConnectionConfig` union type

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/types/workspace.ts` - Add Supabase type definitions

---

### 6.3.2 Supabase Connection Config Component

- [ ] Create `SupabaseConnectionConfig.tsx`
- [ ] Add connection string input field
- [ ] Add connection string validation
- [ ] Add "Parse Connection String" button
- [ ] Display parsed project ID
- [ ] Display detected region
- [ ] Display connection mode
- [ ] Add manual override fields
- [ ] Add password input field
- [ ] Integrate SSH tunnel configuration
- [ ] Add "Test Connection" button
- [ ] Display Supabase metadata after connection

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src/components/SupabaseConnectionConfig.tsx` (~350 lines)

**Features**:

- Connection string parser with auto-fill
- Manual configuration option
- SSH tunnel integration via SshTunnelConfig
- SSL indicator (always enabled for Supabase)
- Connection mode selector
- Test connection with Supabase-specific feedback

---

### 6.3.3 Connection Dialog Integration

- [ ] Add "Supabase" to database type selector
- [ ] Add Supabase-specific form section
- [ ] Handle Supabase connection creation
- [ ] Update form validation for Supabase
- [ ] Add Supabase to connection flow

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/components/ConnectionDialogSimple.tsx`
- `src/components/ConnectionDialog.tsx`

---

### 6.3.4 Supabase Features Panel Component

- [ ] Create `SupabaseFeaturesPanel.tsx`
- [ ] Add auth schema indicator
- [ ] Add storage schema indicator
- [ ] Add functions schema indicator
- [ ] Add real-time subscriptions indicator
- [ ] Display detected Supabase functions
- [ ] Add extension list display

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src/components/SupabaseFeaturesPanel.tsx` (~200 lines)

**Subcomponents**:

- `FeatureCard.tsx` - Individual feature display
- `AuthProviderList.tsx` - Auth providers display
- `BucketList.tsx` - Storage buckets display
- `FunctionList.tsx` - Database functions display

---

## Phase 6.4: Backend Commands for Supabase

### 6.4.1 Connection String Parser Command

- [ ] Implement `parse_supabase_connection_string_command`
- [ ] Add connection string validation
- [ ] Return parsed connection info
- [ ] Add error handling for invalid formats

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/src/commands/supabase.rs` - Supabase-specific commands (~150 lines)

**Command Signature**:

```rust
#[tauri::command]
pub fn parse_supabase_connection_string(
    connection_string: String,
) -> Result<SupabaseConnectionInfo, String>
```

---

### 6.4.2 Workspace Creation Command

- [ ] Implement `create_supabase_workspace_command`
- [ ] Parse connection string
- [ ] Validate Supabase configuration
- [ ] Create workspace with Supabase config
- [ ] Store SSH tunnel configuration
- [ ] Handle connection errors

**Status**: ⏳ **PENDING**

**Command Signature**:

```rust
#[tauri::command]
pub fn create_supabase_workspace_command(
    name: String,
    pool: State<'_, DbPool>,
    connection_string: String,
    password: String,
    ssh_tunnel: Option<SshConfig>,
) -> Result<WorkspaceResponse, String>
```

---

### 6.4.3 Metadata Detection Command

- [ ] Implement `get_supabase_metadata_command`
- [ ] Return Supabase-specific metadata
- [ ] Include schema detection results
- [ ] Include extension list

**Status**: ⏳ **PENDING**

**Command Signature**:

```rust
#[tauri::command]
pub fn get_supabase_metadata_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<SupabaseMetadata, String>
```

---

### 6.4.4 Command Registration

- [ ] Register `parse_supabase_connection_string_command`
- [ ] Register `create_supabase_workspace_command`
- [ ] Register `get_supabase_metadata_command`
- [ ] Add to invoke_handler

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/lib.rs` - Register Supabase commands
- `src-tauri/src/commands/mod.rs` - Add supabase module export

---

## Phase 6.5: Workspace Store for Supabase

### 6.5.1 Store Type Updates

- [ ] Add Supabase to `CreateWorkspaceParams` union
- [ ] Define `SupabaseConnectionInfo` type
- [ ] Update store state types

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src/stores/workspace-store.ts`

---

### 6.5.2 Connection String Parsing Method

- [ ] Implement `parseSupabaseConnectionString` method
- [ ] Call backend parser command
- [ ] Handle parsing errors
- [ ] Return typed connection info

**Status**: ⏳ **PENDING**

**Method Signature**:

```typescript
parseSupabaseConnectionString: (connStr: string) =>
  Promise<SupabaseConnectionInfo>;
```

---

### 6.5.3 Workspace Creation Method

- [ ] Implement `createSupabaseWorkspace` method
- [ ] Handle connection string parameter
- [ ] Handle password parameter
- [ ] Handle SSH tunnel configuration
- [ ] Update workspace list on success
- [ ] Handle errors appropriately

**Status**: ⏳ **PENDING**

**Method Signature**:

```typescript
createSupabaseWorkspace: (params: {
  name: string;
  connectionString: string;
  password: string;
  sshTunnel?: SshConfig;
}) => Promise<void>;
```

---

## Phase 6.6: Supabase Schema Enrichment

### 6.6.1 Schema Detection Backend

- [ ] Implement `detect_supabase_features()` method
- [ ] Implement `check_auth_tables()` method
- [ ] Implement `check_storage_tables()` method
- [ ] Implement `check_functions_tables()` method
- [ ] Implement `check_realtime_tables()` method
- [ ] Implement `get_supabase_functions()` method
- [ ] Return structured SupabaseFeatures object

**Status**: ⏳ **PENDING**

**Files to Modify**:

- `src-tauri/src/database/providers/supabase.rs`

---

### 6.6.2 Auth Schema Detection

- [ ] Detect `auth.users` table
- [ ] Detect `auth.identities` table
- [ ] Detect `auth.refresh_tokens` table
- [ ] Detect `auth.sessions` table
- [ ] Identify configured auth providers
- [ ] Return AuthSchemaInfo structure

**Status**: ⏳ **PENDING**

**Auth Providers to Detect**:

- Email
- Phone
- OAuth (Google, GitHub, GitLab, etc.)
- Magic links
- SAML

---

### 6.6.3 Storage Schema Detection

- [ ] Detect `storage.buckets` table
- [ ] Detect `storage.objects` table
- [ ] Detect `storage.migrations` table
- [ ] List configured buckets
- [ ] Return StorageSchemaInfo structure

**Status**: ⏳ **PENDING**

---

### 6.6.4 Functions Schema Detection

- [ ] Detect `functions.deployments` table
- [ ] Detect `functions.logs` table
- [ ] Count deployed functions
- [ ] Return FunctionsSchemaInfo structure

**Status**: ⏳ **PENDING**

---

### 6.6.5 Real-time Detection

- [ ] Detect `realtime.subscription` table
- [ ] Identify active subscriptions
- [ ] Return RealtimeInfo structure

**Status**: ⏳ **PENDING**

---

### 6.6.6 Supabase Functions Enumeration

- [ ] Query `pg_proc` for Supabase functions
- [ ] Extract function signatures
- [ ] Categorize by schema (auth, storage, net, etc.)
- [ ] Return structured function list

**Status**: ⏳ **PENDING**

**Functions to Detect**:

- `auth.uid()` - Get current user ID
- `auth.email()` - Get current user email
- `auth.role()` - Get current user role
- `storage.filename()` - Get storage filename
- `storage.foldername()` - Get storage folder name
- `net.http_get()` - Make HTTP GET request
- `net.http_post()` - Make HTTP POST request

---

## Phase 6.7: Testing and Documentation

### 6.7.1 Integration Tests

- [ ] Test direct connection string parsing
- [ ] Test pooler connection string parsing
- [ ] Test Supabase connection without SSH
- [ ] Test Supabase connection with SSH tunnel
- [ ] Test metadata detection
- [ ] Test auth schema detection
- [ ] Test storage schema detection
- [ ] Test functions schema detection
- [ ] Test workspace creation
- [ ] Test workspace switching

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/tests/integration_supabase.rs` (~300 lines)

**Tests Expected**: 10-12 tests

---

### 6.7.2 Docker Test Environment

- [ ] Create `docker-compose-supabase.yml`
- [ ] Add PostgreSQL configured like Supabase
- [ ] Add SSH bastion host container
- [ ] Create Supabase schema initialization scripts
- [ ] Add test data fixtures

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/tests/docker-compose-supabase.yml` (~60 lines)
- `src-tauri/tests/fixtures/supabase-schemas/` - Directory for SQL fixtures

**Services**:

```yaml
services:
  ssh-bastion:
    image: linuxserver/openssh-server:latest
    container_name: dblens-ssh-bastion

  postgres-supabase:
    image: postgres:15-alpine
    container_name: dblens-postgres-supabase
    # Configured with Supabase-like schemas
```

---

### 6.7.3 Unit Tests

- [ ] Test connection string parser (8-10 tests)
- [ ] Test Supabase provider (9-12 tests)
- [ ] Test metadata detection
- [ ] Test schema detection methods
- [ ] Test function enumeration

**Status**: ⏳ **PENDING**

**Total Tests Expected**: 25-30 tests

---

### 6.7.4 Manual Testing

- [ ] Connect to real Supabase project (direct mode)
- [ ] Connect to real Supabase project (pooler mode)
- [ ] Connect with SSH tunnel to Supabase
- [ ] Verify auth schema detection
- [ ] Verify storage schema detection
- [ ] Verify functions schema detection
- [ ] Verify metadata display in UI
- [ ] Test connection string parsing
- [ ] Test manual configuration
- [ ] Test SSH tunnel with Supabase
- [ ] Verify SSL enforcement
- [ ] Test workspace persistence
- [ ] Test credential storage (keyring)

**Status**: ⏳ **PENDING**

**Files to Create**:

- `src-tauri/tests/MANUAL_TESTING_SUPABASE.md`

---

### 6.7.5 User Documentation

- [ ] Write Supabase connection guide
- [ ] Document connection string formats
- [ ] Document SSH tunnel setup for Supabase
- [ ] Add screenshots of Supabase UI
- [ ] Document connection modes (direct, pooler, pooler-transaction)
- [ ] Document Supabase features detected
- [ ] Add troubleshooting section
- [ ] Add security best practices

**Status**: ⏳ **PENDING**

**Files to Create**:

- `docs/PHASE_6_SUPABASE_INTEGRATION.md` (~400 lines)
- `docs/SUPABASE_CONNECTION_GUIDE.md`

---

### 6.7.6 Developer Documentation

- [ ] Document SupabaseConfig structure
- [ ] Document SupabaseConnectionMode enum
- [ ] Document provider architecture
- [ ] Add code examples
- [ ] Document metadata detection algorithm
- [ ] Document schema detection logic
- [ ] Add API reference

**Status**: ⏳ **PENDING**

**Files to Create**:

- `docs/PHASE_6.1_SUPABASE_PARSER.md`
- `docs/PHASE_6.2_SUPABASE_PROVIDER.md`
- `docs/PHASE_6.3_SUPABASE_UI.md`

---

## Summary

### Files to Create (15)

1. `src-tauri/src/database/supabase.rs` (~400 lines)
2. `src-tauri/src/database/providers/supabase.rs` (~500 lines)
3. `src-tauri/src/commands/supabase.rs` (~150 lines)
4. `src/components/SupabaseConnectionConfig.tsx` (~350 lines)
5. `src/components/SupabaseFeaturesPanel.tsx` (~200 lines)
6. `src/components/FeatureCard.tsx` (~50 lines)
7. `src/components/AuthProviderList.tsx` (~50 lines)
8. `src/components/BucketList.tsx` (~50 lines)
9. `src/components/FunctionList.tsx` (~50 lines)
10. `src-tauri/tests/integration_supabase.rs` (~300 lines)
11. `src-tauri/tests/docker-compose-supabase.yml` (~60 lines)
12. `src-tauri/tests/fixtures/supabase-schemas/` (directory)
13. `src-tauri/tests/MANUAL_TESTING_SUPABASE.md`
14. `docs/PHASE_6_SUPABASE_INTEGRATION.md` (~400 lines)
15. `docs/SUPABASE_CONNECTION_GUIDE.md`

### Files to Modify (7)

1. `src-tauri/src/database/mod.rs` - Add supabase module export
2. `src-tauri/src/database/config.rs` - Add SupabaseConfig
3. `src-tauri/src/database/providers/mod.rs` - Add supabase provider export
4. `src-tauri/src/commands/mod.rs` - Add supabase commands export
5. `src-tauri/src/lib.rs` - Register Supabase commands
6. `src/types/workspace.ts` - Add Supabase types
7. `src/stores/workspace-store.ts` - Add Supabase methods
8. `src/components/ConnectionDialogSimple.tsx` - Integrate Supabase UI
9. `src/components/ConnectionDialog.tsx` - Integrate Supabase UI

### Dependencies to Add

```toml
# src-tauri/Cargo.toml
url = "2.5"  # For connection string parsing
```

### Estimated Effort

- Phase 6.1 (Parser): 4-6 hours
- Phase 6.2 (Provider): 6-8 hours
- Phase 6.3 (UI): 4-6 hours
- Phase 6.4 (Commands): 2-3 hours
- Phase 6.5 (Store): 2-3 hours
- Phase 6.6 (Enrichment): 4-6 hours
- Phase 6.7 (Testing/Docs): 4-6 hours

**Total Estimated: 26-38 hours of development**

### Success Criteria

- [ ] Users can connect to Supabase databases via connection string
- [ ] Connection string parser handles all Supabase formats
- [ ] SSH tunneling works with Supabase connections
- [ ] Supabase metadata detected (auth, storage, functions schemas)
- [ ] Supabase functions enumerated
- [ ] UI displays Supabase-specific features
- [ ] Connection modes (direct, pooler) supported
- [ ] SSL enforced for all Supabase connections
- [ ] Comprehensive test coverage (25-30 tests)
- [ ] User documentation complete

### Post-MVP Priority

- **High**: Supabase is popular and commonly used
- **Medium**: Can connect via standard PostgreSQL without this
- **Low**: Not required for core functionality

### Current Progress

**Overall Progress**: 0% (Not started)

**Phase Progress**:

- Phase 6.1: 0% (0/9 tasks)
- Phase 6.2: 0% (0/12 tasks)
- Phase 6.3: 0% (0/8 tasks)
- Phase 6.4: 0% (0/4 tasks)
- Phase 6.5: 0% (0/3 tasks)
- Phase 6.6: 0% (0/6 tasks)
- Phase 6.7: 0% (0/6 tasks)

**Total Tasks**: 48 tasks
**Completed**: 0
**In Progress**: 0
**Pending**: 48
