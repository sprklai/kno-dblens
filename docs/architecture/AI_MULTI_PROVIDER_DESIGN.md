# AI Multi-Provider Configuration Design

**Date:** 2025-01-25
**Status:** Design Phase - Ready for Implementation

---

## Overview

Enable users to configure multiple AI providers (OpenAI, Anthropic, Gemini, OpenRouter, Vercel AI Gateway, Ollama, and custom providers) with per-provider API key management. Only providers with saved API keys appear in the model selector.

---

## Table of Contents

1. [Architecture](#architecture)
2. [Provider Definitions](#provider-definitions)
3. [Data Model](#data-model)
4. [Frontend Components](#frontend-components)
5. [Backend Implementation](#backend-implementation)
6. [API Reference](#api-reference)
7. [Error Handling](#error-handling)
8. [Implementation Steps](#implementation-steps)

---

## Architecture

### Design Principles

1. **Provider-Agnostic**: AI gateways and direct providers unified at API level
2. **Secure Storage**: API keys stored in OS keychain, never in database
3. **Progressive Disclosure**: Only show providers with saved API keys
4. **YAGNI**: Pre-defined providers + custom option, no over-engineering

### Provider Types

| Type      | Description                               | API Key Required | Examples                      |
| --------- | ----------------------------------------- | ---------------- | ----------------------------- |
| `direct`  | Direct provider API                       | Yes              | OpenAI, Anthropic, Gemini     |
| `gateway` | AI gateway aggregating multiple providers | Yes              | OpenRouter, Vercel AI Gateway |
| `local`   | Local LLM server                          | No               | Ollama                        |
| `custom`  | User-defined provider                     | User-defined     | Custom endpoints              |

### Gateway vs Direct Provider

**Gateways** use prefixed model IDs: `{provider}/{model}`

- `openrouter/anthropic/claude-3.5-sonnet`
- `vercel_gateway/openai/gpt-4o`

**Direct providers** use raw model IDs:

- `gpt-4o`
- `claude-3-5-sonnet-20241022`

Both are OpenAI-compatible at the protocol level.

---

## Provider Definitions

### File Structure

```
src/
└── lib/
    └── ai-providers.ts          [NEW] - All provider definitions and model lists
```

### Provider Configuration

```typescript
// src/lib/ai-providers.ts

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  requiresApiKey: boolean;
  type: "direct" | "gateway" | "local" | "custom";
  apiKeyLabel?: string;
  models: string[];
}

export const STANDARD_PROVIDERS: Record<string, ProviderConfig> = {
  // === Direct Providers ===
  openai: {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    requiresApiKey: true,
    type: "direct",
    apiKeyLabel: "OpenAI API Key",
    models: [
      // Latest flagship (Jan 2025)
      "gpt-5.2",
      // GPT 4.1 series
      "gpt-4.1",
      "gpt-4.1-mini",
      // GPT-4o (legacy but supported)
      "gpt-4o",
      "gpt-4o-mini",
      // Reasoning models
      "o3",
      "o3-mini",
      "o4-mini",
    ],
  },

  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    requiresApiKey: true,
    type: "direct",
    apiKeyLabel: "Anthropic API Key",
    models: [
      // Claude 4.5 series (latest - Oct/Nov 2025)
      "claude-opus-4.5",
      "claude-sonnet-4.5",
      "claude-haiku-4.5",
      // Claude 3.7 series (hybrid reasoning)
      "claude-3.7-sonnet-20250219",
      // Claude 3.5 series (stable)
      "claude-3.5-sonnet-20241022",
      "claude-3.5-haiku-20241022",
    ],
  },

  gemini: {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    requiresApiKey: true,
    type: "direct",
    apiKeyLabel: "Gemini API Key",
    models: [
      // Gemini 2.5 Series (Latest - May 2025)
      "gemini-2.5-pro",
      "gemini-2.5-pro-exp",
      "gemini-2.5-flash",
      "gemini-2.5-flash-exp",
      "gemini-2.5-flash-lite",
      "gemini-2.5-flash-lite-exp",
      "gemini-2.5-flash-preview-09-2025",
      // Gemini 3 Series
      "gemini-3-flash",
      "gemini-3-flash-exp",
      // Gemini 2.0 Series
      "gemini-2.0-flash",
      "gemini-2.0-flash-exp",
      "gemini-2.0-flash-lite",
      "gemini-2.0-flash-thinking",
      "gemini-2.0-flash-live",
      // Legacy
      "gemini-1.5-pro",
      "gemini-1.5-flash",
    ],
  },

  // === AI Gateways ===
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    requiresApiKey: true,
    type: "gateway",
    apiKeyLabel: "OpenRouter API Key",
    models: [
      // Anthropic
      "anthropic/claude-opus-4.5",
      "anthropic/claude-sonnet-4.5",
      "anthropic/claude-haiku-4.5",
      "anthropic/claude-3.7-sonnet-20250219",
      "anthropic/claude-3.5-sonnet",
      // OpenAI
      "openai/gpt-5.2",
      "openai/gpt-4.1",
      "openai/gpt-4.1-mini",
      "openai/gpt-4o",
      "openai/o3-mini",
      // Google
      "google/gemini-2.5-pro",
      "google/gemini-2.5-flash",
      "google/gemini-3-flash",
      "google/gemini-2.0-flash",
      // Other popular
      "deepseek/deepseek-v3",
      "deepseek/deepseek-r1",
      "meta-llama/llama-4-maverick",
      "qwen/qwen-3-coder",
    ],
  },

  vercel_gateway: {
    id: "vercel_gateway",
    name: "Vercel AI Gateway",
    baseUrl: "https://ai-gateway.vercel.sh/v1",
    requiresApiKey: true,
    type: "gateway",
    apiKeyLabel: "Vercel AI Gateway Key",
    models: [
      "openai/gpt-5.2",
      "openai/gpt-4.1",
      "anthropic/claude-sonnet-4.5",
      "anthropic/claude-opus-4.5",
      "google/gemini-2.5-flash",
      "google/gemini-2.0-flash",
      "google/gemini-3-flash",
    ],
  },

  // === Local Provider ===
  ollama: {
    id: "ollama",
    name: "Ollama (Local)",
    baseUrl: "http://localhost:11434/v1",
    requiresApiKey: false,
    type: "local",
    models: [], // Discovered via Ollama's GET /api/tags
  },
};

// Helper to get models for a provider
export function getModelsForProvider(providerId: string): string[] {
  return STANDARD_PROVIDERS[providerId]?.models || [];
}

// Helper to check if provider is local (no API key)
export function isLocalProvider(providerId: string): boolean {
  return STANDARD_PROVIDERS[providerId]?.type === "local";
}
```

---

## Data Model

### Database Schema

```sql
-- Add to ai_providers table
ALTER TABLE ai_providers ADD COLUMN provider_type TEXT NOT NULL DEFAULT 'direct';
ALTER TABLE ai_providers ADD COLUMN api_key_label TEXT;

-- Valid values for provider_type:
-- 'direct' - Direct provider (OpenAI, Anthropic, Gemini)
-- 'gateway' - AI gateway (OpenRouter, Vercel)
-- 'local' - Local provider (Ollama)
-- 'custom' - User-defined provider
```

### Keychain Storage Format

```
Service: com.sprklai.kno
Key format: api_key:{providerId}

Examples:
  api_key:openai         → sk-...
  api_key:anthropic      → sk-ant-...
  api_key:openrouter     → sk-or-...
  api_key:vercel_gateway → eyJ...
  api_key:custom_xyz     → (user's custom key)
```

### Type Definitions

```typescript
// src/lib/models.ts

export type ProviderType = "direct" | "gateway" | "local" | "custom";

export interface AIProvider {
  id: string;
  name: string;
  baseUrl: string;
  requiresApiKey: boolean;
  providerType: ProviderType;
  apiKeyLabel?: string;
  isActive: boolean;
}

export interface ProviderWithKeyStatus extends AIProvider {
  hasApiKey: boolean;
  models: AIModel[];
}

export interface AIModel {
  id: string;
  providerId: string;
  modelId: string;
  displayName: string;
  contextLimit?: number;
  isCustom: boolean;
  isActive: boolean;
}
```

---

## Frontend Components

### Component Structure

```
src/
├── lib/
│   └── ai-providers.ts                 [NEW] - Provider definitions & model lists
│
├── components/
│   ├── settings/
│   │   ├── AISettingsTab.tsx           [NEW] - Main AI Providers settings tab
│   │   ├── ProviderList.tsx            [NEW] - List of configured providers
│   │   ├── ProviderCard.tsx            [NEW] - Single provider card with actions
│   │   ├── AddProviderDialog.tsx       [NEW] - Add provider/API key dialog
│   │   └── ConfigureProviderBanner.tsx [NEW] - Inline banner (no keys warning)
│   │
│   └── ai-elements/
│       └── provider-model-selector.tsx [MODIFY] - Filter by API keys
│
├── routes/
│   └── settings.tsx                    [MODIFY] - Add AI Providers tab
│
└── stores/
    └── llm.ts                          [MODIFY] - Multi-provider key management
```

### AISettingsTab Component

```typescript
// src/components/settings/AISettingsTab.tsx

interface AISettingsTabProps {
  className?: string;
}

export function AISettingsTab({ className }: AISettingsTabProps) {
  const { providers, saveApiKey, removeApiKey, testConnection } = useLLMStore();

  return (
    <div className="space-y-6">
      {/* Header with add button */}
      <div className="flex justify-between items-center">
        <h2>AI Providers</h2>
        <AddProviderButton />
      </div>

      {/* Provider list */}
      <ProviderList
        providers={providers.filter(p => p.hasApiKey || p.type === 'local')}
        onSaveKey={saveApiKey}
        onRemoveKey={removeApiKey}
        onTest={testConnection}
      />

      {/* Ollama section (always shown, no key required) */}
      <OllamaSetupCard />
    </div>
  );
}
```

### ProviderCard Component

```typescript
// src/components/settings/ProviderCard.tsx

interface ProviderCardProps {
  provider: ProviderWithKeyStatus;
  onSaveKey: (providerId: string, key: string) => Promise<void>;
  onRemoveKey: (providerId: string) => Promise<void>;
  onTest: (providerId: string) => Promise<TestResult>;
}

export function ProviderCard({ provider, onSaveKey, onRemoveKey, onTest }: ProviderCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <ProviderIcon providerId={provider.id} />
          <div>
            <CardTitle>{provider.name}</CardTitle>
            <CardDescription>{provider.baseUrl}</CardDescription>
          </div>
          <Badge variant={provider.hasApiKey ? 'success' : 'secondary'}>
            {provider.hasApiKey ? 'Configured' : 'No API Key'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent>
        {isEditing ? (
          <ApiKeyInput
            value={apiKey}
            onChange={setApiKey}
            show={showKey}
            onToggleShow={() => setShowKey(!showKey)}
            onSave={() => onSaveKey(provider.id, apiKey)}
            onCancel={() => setIsEditing(false)}
          />
        ) : (
          <div className="flex gap-2">
            <Button onClick={() => setIsEditing(true)}>
              {provider.hasApiKey ? 'Update Key' : 'Add Key'}
            </Button>
            {provider.hasApiKey && (
              <>
                <Button variant="outline" onClick={() => onTest(provider.id)}>
                  Test Connection
                </Button>
                <Button variant="ghost" onClick={() => onRemoveKey(provider.id)}>
                  Remove
                </Button>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
```

### ConfigureProviderBanner Component

```typescript
// src/components/settings/ConfigureProviderBanner.tsx

interface ConfigureProviderBannerProps {
  onDismiss: () => void;
  onConfigure: () => void;
}

export function ConfigureProviderBanner({ onDismiss, onConfigure }: ConfigureProviderBannerProps) {
  return (
    <Alert variant="warning" className="relative">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>No AI Provider Configured</AlertTitle>
      <AlertDescription>
        Add an API key to use AI features like schema interpretation and query explanation.
      </AlertDescription>
      <div className="flex gap-2 mt-3">
        <Button size="sm" onClick={onConfigure}>
          Configure AI Provider
        </Button>
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    </Alert>
  );
}
```

### Updated LLM Store

```typescript
// src/stores/llm.ts

interface LLMState {
  // Existing
  currentProvider: string | null;
  currentModel: string | null;
  providers: ProviderWithModels[];
  apiKeys: Record<string, string>;

  // New
  hasAnyApiKey: boolean;
  configuredProviders: ProviderWithKeyStatus[];

  // Actions
  loadApiKeys: () => Promise<void>;
  saveApiKey: (providerId: string, key: string) => Promise<void>;
  removeApiKey: (providerId: string) => Promise<void>;
  checkApiKeyStatus: () => Promise<Record<string, boolean>>;
  testProviderConnection: (
    providerId: string,
    modelId: string
  ) => Promise<TestResult>;
}
```

---

## Backend Implementation

### Database Migration

```sql
-- migrations/2025-01-25-000000_add_ai_providers/up.sql

-- Add provider type and label columns
ALTER TABLE ai_providers ADD COLUMN provider_type TEXT NOT NULL DEFAULT 'direct';
ALTER TABLE ai_providers ADD COLUMN api_key_label TEXT;

-- Update existing providers
UPDATE ai_providers SET
  provider_type = 'gateway',
  api_key_label = 'OpenRouter API Key'
WHERE id = 'openrouter';

UPDATE ai_providers SET
  provider_type = 'gateway',
  api_key_label = 'Vercel AI Gateway Key'
WHERE id = 'vercel_gateway';

-- Insert standard providers
INSERT INTO ai_providers (id, name, base_url, requires_api_key, provider_type, api_key_label, is_active, created_at)
VALUES
  ('openai', 'OpenAI', 'https://api.openai.com/v1', 1, 'direct', 'OpenAI API Key', 1, datetime('now')),
  ('anthropic', 'Anthropic', 'https://api.anthropic.com/v1', 1, 'direct', 'Anthropic API Key', 1, datetime('now')),
  ('gemini', 'Google Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', 1, 'direct', 'Gemini API Key', 1, datetime('now')),
  ('ollama', 'Ollama (Local)', 'http://localhost:11434/v1', 0, 'local', NULL, 1, datetime('now'));

-- Insert models for new providers (see ai-providers.ts for full list)
-- ... model INSERT statements ...
```

### New Tauri Commands

```rust
// src-tauri/src/commands/provider.rs

use tauri::State;
use crate::keyring::Keyring;
use crate::db::DbPool;

#[tauri::command]
pub async fn get_providers_with_key_status_command(
    state: State<'_, DbPool>,
    keyring: State<'_, Keyring>,
) -> Result<Vec<ProviderWithKeyStatus>, String> {
    // Fetch all providers from database
    // Check keyring for API key existence
    // Return list with hasApiKey boolean
}

#[tauri::command]
pub async fn add_custom_provider_command(
    name: String,
    base_url: String,
    requires_api_key: bool,
    state: State<'_, DbPool>,
) -> Result<String, String> {
    // Generate unique ID (custom_<timestamp>)
    // Save to ai_providers table
    // Return provider ID
}

#[tauri::command]
pub async fn delete_custom_provider_command(
    provider_id: String,
    state: State<'_, DbPool>,
    keyring: State<'_, Keyring>,
) -> Result<(), String> {
    // Only allow deleting custom providers
    // Delete from database
    // Remove API key from keychain
}

#[tauri::command]
pub async fn test_provider_connection_command(
    provider_id: String,
    model_id: String,
    state: State<'_, ConnectionManager>,
) -> Result<TestResult, String> {
    // Make minimal test call to provider
    // Return success/failure with latency
}

#[tauri::command]
pub async fn list_ollama_models_command(
) -> Result<Vec<String>, String> {
    // Call Ollama GET /api/tags
    // Return list of model names
}
```

### New Provider Implementations

```rust
// src-tauri/src/ai/providers/openai.rs

use async_openai::{
    types::{CreateChatCompletionRequest, ChatCompletionMessage},
    Client,
};

pub struct OpenAIProvider {
    api_key: String,
    base_url: String,
}

#[async_trait]
impl LLMProvider for OpenAIProvider {
    async fn complete(&self, prompt: &str, model: &str) -> Result<String, String> {
        let client = Client::new()
            .with_api_key(&self.api_key)
            .with_base_url(&self.base_url);

        let request = CreateChatCompletionRequest {
            model: model.to_string(),
            messages: vec![ChatCompletionMessage::user {
                content: prompt.to_string(),
                name: None,
            }],
            ..Default::default()
        };

        let response = client.chat().create(request).await
            .map_err(|e| e.to_string())?;

        Ok(response.choices[0].message.content.clone())
    }

    fn context_limit(&self, model: &str) -> usize {
        match model {
            "gpt-5.2" => 200000,
            "gpt-4.1" => 128000,
            "gpt-4.1-mini" => 128000,
            "gpt-4o" => 128000,
            "gpt-4o-mini" => 128000,
            "o3" => 200000,
            "o3-mini" => 200000,
            _ => 128000,
        }
    }
}
```

---

## API Reference

### Frontend Tauri Invokes

| Command                                 | Purpose                        | Returns                   |
| --------------------------------------- | ------------------------------ | ------------------------- |
| `keychain_set`                          | Store API key                  | `void`                    |
| `keychain_get`                          | Retrieve API key               | `string`                  |
| `keychain_delete`                       | Delete API key                 | `void`                    |
| `keychain_exists`                       | Check if key exists            | `boolean`                 |
| `get_providers_with_key_status_command` | List providers with key status | `ProviderWithKeyStatus[]` |
| `add_custom_provider_command`           | Add custom provider            | `string` (provider ID)    |
| `delete_custom_provider_command`        | Delete custom provider         | `void`                    |
| `test_provider_connection_command`      | Test provider connectivity     | `TestResult`              |
| `list_ollama_models_command`            | Get Ollama model list          | `string[]`                |

### Existing Commands (Reused)

| Command                             | Purpose                       |
| ----------------------------------- | ----------------------------- |
| `configure_llm_provider_command`    | Save selected provider/model  |
| `get_llm_provider_config_command`   | Get current selection         |
| `list_providers_and_models_command` | List all providers and models |
| `add_custom_model_command`          | Add custom model to provider  |
| `delete_model_command`              | Delete custom model           |

---

## Error Handling

### Scenarios

| Scenario                    | Detection               | Handling                      |
| --------------------------- | ----------------------- | ----------------------------- |
| No API keys configured      | Check on AI feature use | Show banner, disable features |
| Invalid API key             | Test connection fails   | Show error, allow re-entry    |
| Provider unreachable        | HTTP error / timeout    | Show error message            |
| Ollama not running          | Connection refused      | Show "Start Ollama" message   |
| Custom provider invalid URL | URL validation on save  | Validate format before saving |
| Model deprecated            | API returns 404         | Remove from list, notify user |
| Rate limit exceeded         | 429 response            | Show retry message            |
| Insufficient quota          | 401/403 with quota info | Show quota error              |

### Test Result Type

```typescript
interface TestResult {
  success: boolean;
  latency?: number;
  error?: string;
  model?: string;
}
```

---

## Implementation Steps

### Phase 1: Foundation

1. Create `src/lib/ai-providers.ts` with all provider definitions
2. Write database migration for new providers
3. Update type definitions in `src/lib/models.ts`

### Phase 2: Backend

4. Implement `get_providers_with_key_status_command`
5. Implement `test_provider_connection_command`
6. Implement `list_ollama_models_command`
7. Implement `add_custom_provider_command`
8. Implement `delete_custom_provider_command`

### Phase 3: Provider Implementations

9. Create `openai.rs` provider
10. Create `anthropic.rs` provider
11. Create `gemini.rs` provider
12. Create `ollama.rs` provider with model discovery

### Phase 4: Frontend Store

13. Update `llm.ts` store with multi-provider support
14. Add `apiKeys` state management
15. Add `hasAnyApiKey` derived state
16. Add `checkApiKeyStatus` action

### Phase 5: UI Components

17. Create `AISettingsTab.tsx`
18. Create `ProviderCard.tsx`
19. Create `AddProviderDialog.tsx`
20. Create `ConfigureProviderBanner.tsx`

### Phase 6: Integration

21. Update `settings.tsx` to include AI Providers tab
22. Modify `provider-model-selector.tsx` to filter by API keys
23. Add banner display logic in workspace routes

### Phase 7: Testing

24. Test provider connection for each type
25. Test API key save/load/delete operations
26. Test custom provider add/delete
27. Test Ollama model discovery
28. Test model selector filtering
29. Test banner display/dismiss behavior

---

## References

- [OpenAI Models](https://platform.openai.com/docs/models)
- [Claude Models](https://platform.claude.com/docs/en/about-claude/models/overview)
- [Gemini Models](https://ai.google.dev/gemini-api/docs/models)
- [OpenRouter Models](https://openrouter.ai/models)
- [Vercel AI Gateway](https://vercel.com/docs/ai-gateway)
- [Ollama API](https://docs.ollama.com/api/introduction)
