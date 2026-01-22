# Phase 4.6: LLM Commands - Implementation Documentation

**Status**: ✅ **COMPLETE** (2026-01-21)

## Overview

Implemented LLM provider configuration commands to enable the Settings UI to configure Vercel AI Gateway API keys and model selection. This phase adds the backend support for the AI Provider settings tab.

## Files Created

### Command Module

- **`src-tauri/src/commands/llm.rs`** (157 lines)
  - `configure_llm_provider_command` - Save API key and model preference
  - `test_llm_provider_command` - Test connection to Vercel AI Gateway
  - `get_llm_provider_config_command` - Retrieve current configuration

### Database Migration

- **`src-tauri/migrations/2026-01-21-222700_add_llm_settings/up.sql`**
  - Adds `llm_model TEXT NOT NULL DEFAULT 'anthropic/claude-sonnet-4.5'`
  - Adds `use_cloud_llm INTEGER NOT NULL DEFAULT 1`
  - Adds `explanation_verbosity TEXT NOT NULL DEFAULT 'balanced'`

- **`src-tauri/migrations/2026-01-21-222700_add_llm_settings/down.sql`**
  - Rollback script to remove LLM settings fields

## Files Modified

### Database Schema

- **`src-tauri/src/database/schema.rs`**
  - Updated `settings` table schema with three new fields

### Settings Model

- **`src-tauri/src/database/models/settings.rs`**
  - Added `llm_model: String` to `SettingsRow`, `Settings`, `SettingsUpdate`, `SettingsChangeset`
  - Added `use_cloud_llm: bool` (stored as INTEGER in database)
  - Added `explanation_verbosity: String`
  - Updated `from_row()` conversion
  - Updated `From<SettingsUpdate>` implementation

### Command Registration

- **`src-tauri/src/commands/mod.rs`**
  - Added `pub mod llm;` export

- **`src-tauri/src/lib.rs`**
  - Registered three new commands in `invoke_handler!`:
    - `commands::llm::configure_llm_provider_command`
    - `commands::llm::test_llm_provider_command`
    - `commands::llm::get_llm_provider_config_command`

## Features Implemented

### 1. Configure LLM Provider

**Command**: `configure_llm_provider`

**Input**:

```typescript
{
  api_key: string;
  model: string;
}
```

**Behavior**:

- Stores API key in OS keychain using `CredentialStore`
- Stores model preference in SQLite database
- Returns success/error response

**Security**: API key is never stored in database or config files, only in OS keychain.

### 2. Test LLM Provider

**Command**: `test_llm_provider`

**Input**:

```typescript
{
  api_key: string;
  model: string;
}
```

**Output**:

```typescript
{
  success: boolean;
  message: string;
  model?: string;
}
```

**Behavior**:

- Creates temporary `VercelAIGatewayProvider` instance
- Makes simple test completion request
- Returns user-friendly error messages for common scenarios:
  - Invalid API key (401/403)
  - Model not found (404)
  - Network errors

### 3. Get LLM Provider Config

**Command**: `get_llm_provider_config`

**Output**:

```typescript
{
  api_key: string;
  model: string;
}
```

**Behavior**:

- Retrieves API key from OS keychain
- Retrieves model preference from database
- Returns empty config if not configured (doesn't error)

## Integration with Frontend

The `SettingsDialog.tsx` component already calls these commands:

- **Line 51-57**: Loads config on dialog open via `get_llm_provider_config`
- **Line 76-84**: Saves API key changes via `configure_llm_provider`
- **Line 87-98**: Saves model changes via `configure_llm_provider`

The frontend uses snake_case command names without the `_command` suffix, which is automatically handled by Tauri's `#[tauri::command]` macro.

## Database Migration

The migration adds three new columns to the `settings` table:

```sql
ALTER TABLE settings ADD COLUMN llm_model TEXT NOT NULL DEFAULT 'anthropic/claude-sonnet-4.5';
ALTER TABLE settings ADD COLUMN use_cloud_llm INTEGER NOT NULL DEFAULT 1;
ALTER TABLE settings ADD COLUMN explanation_verbosity TEXT NOT NULL DEFAULT 'balanced'
  CHECK(explanation_verbosity IN ('concise', 'balanced', 'detailed'));
```

**Note**: The migration has NOT been run yet. To apply it, run:

```bash
cd src-tauri
diesel migration run
```

## Testing

### Build Test

```bash
cd src-tauri
cargo build
```

**Result**: ✅ Build successful with no errors (only warnings for unused code)

### Unit Tests

The `llm.rs` module includes two unit tests:

1. `test_llm_provider_config_serialization` - Verifies JSON serialization
2. `test_test_result_serialization` - Verifies TestResult serialization

Run tests:

```bash
cd src-tauri
cargo test commands::llm::tests --lib
```

### Manual Testing

To test the implementation:

1. Run the application: `pnpm tauri dev`
2. Open Settings dialog
3. Navigate to "AI Provider" tab
4. Enter a Vercel AI Gateway API key
5. Select a model from dropdown
6. Click "Test Connection" (if implemented in UI)
7. Verify settings are saved and persist after reopening

## Dependencies

No new dependencies were added. All required crates were already in `Cargo.toml`:

- `keyring` - OS keychain access
- `reqwest` - HTTP requests to Vercel AI Gateway
- `serde`, `serde_json` - Serialization
- `tauri` - Command macros

## Security Considerations

1. **API Key Storage**: API keys are stored in OS keychain, never in database or config files
2. **Secure Transmission**: API keys are transmitted securely via Tauri IPC
3. **Error Messages**: Error messages don't leak sensitive information
4. **Read-Only Testing**: Test connection only makes a simple read request

## Future Enhancements

1. Support for multiple API keys (different providers)
2. API key validation before saving
3. Model availability checking
4. Usage tracking and quota monitoring
5. Support for local LLM providers

## Related Files

- Frontend: `src/components/SettingsDialog.tsx`
- Frontend: `src/components/settings/VercelAISettings.tsx`
- Backend: `src-tauri/src/ai/providers/vercel_gateway.rs`
- Backend: `src-tauri/src/services/credential_store.rs`
