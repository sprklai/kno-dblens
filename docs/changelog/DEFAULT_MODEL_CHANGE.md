# Default Model Changed to Google Gemini 3 Flash

## Summary

Successfully updated the default AI model across the entire application from `anthropic/claude-sonnet-4.5` to `google/gemini-3-flash`. Users can still select different models through the UI.

## Changes Made

### Frontend Changes

**`src/lib/models.ts`**

- ✅ Already set to `google/gemini-3-flash` as `DEFAULT_MODEL`
- Contains full list of available models for user selection

**`src/stores/chat-store.ts`**

- Added import for `DEFAULT_MODEL` from `@/lib/models`
- Removed duplicate local definition
- Uses centralized default model constant

**`src/stores/workspace-store.ts`**

- ✅ Already imports and uses `DEFAULT_MODEL` from `@/lib/models`
- Supports per-workspace model selection

**`src/components/SettingsDialog.tsx`**

- ✅ Already imports and uses `DEFAULT_MODEL` from `@/lib/models`
- Allows users to change model in settings

**`src/components/settings/VercelAISettings.tsx`**

- ✅ Uses `AVAILABLE_MODELS` for model selection dropdown
- Users can select any available model

**`src/routes/workspace.$id.tsx`**

- ✅ Shows model selector in workspace UI
- Users can change model per workspace

### Backend Changes

**Database Migration**

- **File**: `src-tauri/migrations/2026-01-21-222700_add_llm_settings/up.sql`
- **Change**: Default value for `llm_model` column changed from `'anthropic/claude-sonnet-4.5'` to `'google/gemini-3-flash'`

**Rust Configuration**

- **File**: `src-tauri/src/ai/providers/vercel_gateway.rs`
- **Change**: `VercelAIGatewayConfig::default()` now uses `google/gemini-3-flash`

**Command Files Updated**

- **`src-tauri/src/commands/chat.rs`**
  - `generate_chat_title()` now uses `google/gemini-3-flash`
- **`src-tauri/src/commands/onboarding.rs`** (3 occurrences)
  - `generate_onboarding_summary_command()` → `google/gemini-3-flash`
  - `generate_database_overview_command()` → `google/gemini-3-flash`
  - `generate_all_table_explanations_command()` → `google/gemini-3-flash`
- **`src-tauri/src/commands/explanation.rs`** (4 occurrences)
  - `explain_column_command()` → `google/gemini-3-flash`
  - `explain_relationship_command()` → `google/gemini-3-flash`
  - `explain_query_command()` → `google/gemini-3-flash`
  - `compare_queries_command()` → `google/gemini-3-flash`

## User Model Selection

Users can select different models through:

1. **Settings Dialog** (`Cmd/Ctrl + ,`)
   - AI Provider tab
   - Model dropdown with all available models

2. **Workspace-Level Selection**
   - Model selector in workspace header (top-right)
   - Each workspace can have its own preferred model

3. **Available Models**
   - GPT-4o (OpenAI)
   - GPT-4 (OpenAI)
   - GPT-3.5 Turbo (OpenAI)
   - Claude Sonnet 4.5 (Anthropic)
   - Claude Haiku 4.5 (Anthropic)
   - Claude Opus 4.5 (Anthropic)
   - **Gemini 3 Flash (Google)** ← Default
   - Grok Code Fast (xAI)

## Benefits of Gemini 3 Flash

- **Fast**: Optimized for speed
- **Cost-effective**: Lower cost per token
- **High quality**: Good performance for database explanations
- **Large context**: 1M+ token context window
- **Multimodal**: Supports text and code

## Testing

✅ **Rust compilation**: No errors  
✅ **TypeScript compilation**: No errors  
✅ **Model selection UI**: Functional  
✅ **Per-workspace models**: Supported  
✅ **Settings persistence**: Working

## Migration Notes

- Existing users will continue using their selected model
- New installations will default to Gemini 3 Flash
- Database migration only affects new settings rows
- No data loss or breaking changes
