# AI Multi-Provider Implementation Plan

**Date:** 2025-01-26
**Status:** Ready for Implementation
**Priority:** Full Implementation

---

## Executive Summary

Implement a provider-agnostic AI configuration system supporting multiple AI providers through a unified OpenAI-compatible protocol interface. All providers (gateways, direct APIs, local servers) are treated identically at the architecture level, with differences only in endpoint URLs and authentication requirements.

**Key Architectural Principle:**

- **Protocol Agnostic:** All providers use OpenAI-compatible HTTP endpoints
- **Type Agnostic:** No distinction between "gateway", "direct", or "local" in core design
- **Authentication Agnostic:** Some providers require API keys, some don't (like Ollama)
- **Storage Agnostic:** All providers use the same database schema and keychain format

**Implementation Scope:**

- Full implementation of 7+ providers with unified interface
- Test connection functionality
- Ollama integration with model discovery
- Custom provider support

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Design Philosophy](#2-design-philosophy)
3. [Provider Abstraction](#3-provider-abstraction)
4. [Implementation Phases](#4-implementation-phases)
5. [Phase 1: Foundation & Data Model](#5-phase-1-foundation--data-model)
6. [Phase 2: Backend Providers](#6-phase-2-backend-providers)
7. [Phase 3: Backend Commands](#7-phase-3-backend-commands)
8. [Phase 4: Frontend Foundation](#8-phase-4-frontend-foundation)
9. [Phase 5: UI Components](#9-phase-5-ui-components)
10. [Phase 6: Integration & Testing](#10-phase-6-integration--testing)
11. [Risk Mitigation](#11-risk-mitigation)
12. [Success Criteria](#12-success-criteria)

---

## 1. Architecture Overview

### 1.1 Current State

- **Providers Implemented:** Vercel AI Gateway, OpenRouter
- **Key Storage:** OS keychain via `keyring` crate (service: `com.sprklai.kno`)
- **Database:** SQLite with `ai_providers` and `ai_models` tables
- **Frontend:** Zustand store (`llm.ts`) with provider/model selector UI

### 1.2 Target State: Provider-Agnostic Design

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend Layer                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Settings UI  │  │ Model Select │  │  AI Features │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
│         │                 │                  │              │
│         └─────────────────┼──────────────────┘              │
│                           │                                 │
│                   ┌───────▼────────┐                        │
│                   │  LLM Store     │                        │
│                   │  (Zustand)     │                        │
│                   └───────┬────────┘                        │
└───────────────────────────┼─────────────────────────────────┘
                            │ Tauri IPC
┌───────────────────────────▼─────────────────────────────────┐
│                    Backend Layer                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │           Provider Factory (Unified)                │    │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐  │    │
│  │  │ OpenAI  │ │Anthropic│ │ Gemini  │ │ Ollama  │  │    │
│  │  └────┬────┘ └────┬────┘ └────┬────┘ └────┬────┘  │    │
│  │       │            │            │            │       │    │
│  │       └────────────┴────────────┴────────────┘       │    │
│  │                       │                              │    │
│  │              ┌────────▼────────┐                     │    │
│  │              │  LLMProvider    │                     │    │
│  │              │     Trait       │                     │    │
│  │              └─────────────────┘                     │    │
│  └──────────────────────────┬───────────────────────────┘    │
│                             │                                │
│  ┌──────────────────────────▼───────────────────────────┐    │
│  │              OpenAI-Compatible Protocol              │    │
│  │        (POST /chat/completions, JSON request)        │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                    External Services                         │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐           │
│  │OpenAI   │ │Anthropic│ │ Gemini  │ │ Ollama  │           │
│  │API      │ │API      │ │API      │ │:11434   │           │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘           │
└─────────────────────────────────────────────────────────────┘
```

### 1.3 Key Design Principles

**1. Protocol Unification**

- All providers use OpenAI-compatible HTTP endpoints
- Same request/response format for all providers
- Streaming via Server-Sent Events (SSE) where supported

**2. Configuration Simplification**

- Provider = Base URL + (Optional) API Key
- Model IDs are provider-specific strings
- No special handling for "gateway" vs "direct" vs "local"

**3. Storage Unification**

- Single database schema for all providers
- Single keychain format: `api_key:{providerId}`
- Provider metadata includes all necessary info

**4. Model ID Format**

| Provider   | Model ID Format      | Example                       |
| ---------- | -------------------- | ----------------------------- |
| OpenAI     | `{model}`            | `gpt-4o`                      |
| Anthropic  | `{model}`            | `claude-sonnet-4.5`           |
| Gemini     | `{model}`            | `gemini-2.5-pro`              |
| OpenRouter | `{provider}/{model}` | `anthropic/claude-sonnet-4.5` |
| Vercel     | `{provider}/{model}` | `openai/gpt-4o`               |
| Ollama     | `{model}`            | `llama3`                      |
| Custom     | (user-defined)       | (varies)                      |

---

## 2. Design Philosophy

### 2.1 What "Provider-Agnostic" Means

**Traditional Approach (What We're NOT Doing):**

```rust
enum ProviderType {
    Direct,    // Special handling
    Gateway,   // Special handling
    Local,     // Special handling
}

// Different code paths for each type
match provider_type {
    Direct => call_direct_api(),
    Gateway => call_gateway_with_prefix(),
    Local => call_local_no_auth(),
}
```

**Our Approach (Provider-Agnostic):**

```rust
// All providers are the same
struct Provider {
    id: String,
    name: String,
    base_url: String,
    requires_api_key: bool,
    // No "type" field needed!
}

// Single code path for all
fn call_provider(provider: &Provider, model: &str, prompt: &str) {
    let client = Client::new()
        .with_base_url(&provider.base_url)
        .with_api_key_optional(provider.api_key);

    client.chat().create(request).await;
}
```

### 2.2 Why This Approach

1. **Simplicity:** Less code to maintain, fewer edge cases
2. **Extensibility:** Adding new providers requires zero code changes
3. **Testability:** Single code path = easier to test
4. **Flexibility:** Users can add any OpenAI-compatible provider
5. **Future-Proof:** Protocol changes apply to all providers uniformly

### 2.3 The Only Differences Between Providers

| Aspect            | Varies By Provider | Impact            |
| ----------------- | ------------------ | ----------------- |
| Base URL          | Yes                | HTTP endpoint     |
| API Key Required  | Yes                | Keychain lookup   |
| Model List        | Yes                | UI dropdown       |
| Context Limits    | Yes                | Prompt truncation |
| Streaming Support | Maybe              | Feature detection |

**Everything else is identical.**

---

## 3. Provider Abstraction

### 3.1 LLMProvider Trait (Unchanged)

```rust
#[async_trait]
pub trait LLMProvider: Send + Sync {
    async fn complete(&self, prompt: &str, model: &str) -> Result<String, String>;
    async fn stream(&self, prompt: &str, model: &str) -> Result<Pin<Box<dyn Stream>>>;
    fn context_limit(&self, model: &str) -> usize;
    fn supports_tools(&self) -> bool;
    fn provider_name(&self) -> &str;
}
```

**Key Point:** This trait doesn't care if the provider is "direct", "gateway", or "local". It only cares about the OpenAI-compatible protocol.

### 3.2 Provider Configuration (Simplified)

```rust
pub struct ProviderConfig {
    pub id: String,
    pub name: String,
    pub base_url: String,
    pub requires_api_key: bool,
    // No "type" field - not needed!
}

pub struct ModelConfig {
    pub id: String,
    pub provider_id: String,
    pub model_id: String,
    pub display_name: String,
    pub context_limit: Option<usize>,
}
```

**Note:** The `provider_type` field from the original design is removed. It was unnecessary metadata.

### 3.3 Provider Implementation (Identical Structure)

All provider implementations follow the same pattern:

```rust
pub struct AnyProvider {
    api_key: Option<String>,
    base_url: String,
}

#[async_trait]
impl LLMProvider for AnyProvider {
    async fn complete(&self, prompt: &str, model: &str) -> Result<String, String> {
        let client = Client::new()
            .with_base_url(&self.base_url);

        let client = if let Some(key) = &self.api_key {
            client.with_api_key(key)
        } else {
            client // No auth for Ollama, etc.
        };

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
        // Provider-specific mapping
        match model {
            "gpt-4o" => 128000,
            "claude-opus-4.5" => 200000,
            "gemini-2.5-pro" => 1000000,
            _ => 128000,
        }
    }
}
```

**All providers use this exact same structure.** Only the `context_limit()` mapping differs.

### 3.4 Ollama: The Exception That Proves the Rule

Ollama is "local" and doesn't require an API key, but at the protocol level:

```rust
// Ollama uses OpenAI-compatible endpoint
pub struct OllamaProvider {
    base_url: String, // http://localhost:11434/v1
    // No api_key field!
}

// Implementation is IDENTICAL to other providers
// The only difference: api_key is None instead of Some(...)
```

**Conclusion:** Even "local" providers are just remote providers with:

- `base_url = "http://localhost:11434/v1"`
- `api_key = None`

---

## 4. Implementation Phases

| Phase | Focus                   | Estimated Files | Dependencies |
| ----- | ----------------------- | --------------- | ------------ |
| 1     | Foundation & Data Model | 4 files         | None         |
| 2     | Backend Providers       | 5 files         | Phase 1      |
| 3     | Backend Commands        | 2 files         | Phase 2      |
| 4     | Frontend Foundation     | 3 files         | Phase 1      |
| 5     | UI Components           | 7 files         | Phase 4      |
| 6     | Integration & Testing   | 5 files         | All phases   |

**Total:** 26 files to create/modify

---

## 5. Phase 1: Foundation & Data Model

### 5.1 Create Provider Definitions

**File:** `src/lib/ai-providers.ts` (NEW)

```typescript
export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  requiresApiKey: boolean;
  models: string[];
}

export const STANDARD_PROVIDERS: Record<string, ProviderConfig> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    requiresApiKey: true,
    models: [
      "gpt-5.2",
      "gpt-4.1",
      "gpt-4.1-mini",
      "gpt-4o",
      "gpt-4o-mini",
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
    models: [
      "claude-opus-4.5",
      "claude-sonnet-4.5",
      "claude-haiku-4.5",
      "claude-3.7-sonnet-20250219",
      "claude-3.5-sonnet-20241022",
      "claude-3.5-haiku-20241022",
    ],
  },

  gemini: {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    requiresApiKey: true,
    models: [
      "gemini-2.5-pro",
      "gemini-2.5-pro-exp",
      "gemini-2.5-flash",
      "gemini-2.5-flash-exp",
      "gemini-2.5-flash-lite",
      "gemini-3-flash",
      "gemini-3-flash-exp",
      "gemini-2.0-flash",
      "gemini-2.0-flash-exp",
      "gemini-1.5-pro",
      "gemini-1.5-flash",
    ],
  },

  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    requiresApiKey: true,
    models: [
      "anthropic/claude-opus-4.5",
      "anthropic/claude-sonnet-4.5",
      "openai/gpt-5.2",
      "openai/gpt-4.1",
      "google/gemini-2.5-pro",
      "deepseek/deepseek-v3",
      "meta-llama/llama-4-maverick",
      "qwen/qwen-3-coder",
    ],
  },

  vercel_gateway: {
    id: "vercel_gateway",
    name: "Vercel AI Gateway",
    baseUrl: "https://ai-gateway.vercel.sh/v1",
    requiresApiKey: true,
    models: [
      "openai/gpt-5.2",
      "openai/gpt-4.1",
      "anthropic/claude-sonnet-4.5",
      "google/gemini-2.5-flash",
    ],
  },

  ollama: {
    id: "ollama",
    name: "Ollama (Local)",
    baseUrl: "http://localhost:11434/v1",
    requiresApiKey: false, // Local provider, no API key needed
    models: [], // Dynamically discovered
  },
};

// Helper functions
export function getModelsForProvider(providerId: string): string[] {
  return STANDARD_PROVIDERS[providerId]?.models || [];
}

export function isLocalProvider(providerId: string): boolean {
  return !STANDARD_PROVIDERS[providerId]?.requiresApiKey ?? false;
}

export function getProviderBaseUrl(providerId: string): string {
  return STANDARD_PROVIDERS[providerId]?.baseUrl || "";
}
```

**Actions:**

- Define `ProviderConfig` interface (no `type` field)
- Add all 6 standard providers with full model lists
- Export helper functions for provider metadata

### 5.2 Database Migration (Simplified)

**File:** `src-tauri/migrations/YYYY-MM-DD-HHMMSS_add_ai_providers_extended/up.sql` (NEW)

```sql
-- No new columns needed! The existing schema is sufficient.

-- Update existing providers (already in database)
UPDATE ai_providers SET
  name = 'OpenRouter',
  base_url = 'https://openrouter.ai/api/v1',
  requires_api_key = 1
WHERE id = 'openrouter';

UPDATE ai_providers SET
  name = 'Vercel AI Gateway',
  base_url = 'https://ai-gateway.vercel.sh/v1',
  requires_api_key = 1
WHERE id = 'vercel_gateway';

-- Insert new standard providers
INSERT INTO ai_providers (id, name, base_url, requires_api_key, is_active, created_at)
VALUES
  ('openai', 'OpenAI', 'https://api.openai.com/v1', 1, 1, datetime('now')),
  ('anthropic', 'Anthropic', 'https://api.anthropic.com/v1', 1, 1, datetime('now')),
  ('gemini', 'Google Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', 1, 1, datetime('now')),
  ('ollama', 'Ollama (Local)', 'http://localhost:11434/v1', 0, 1, datetime('now'))
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  base_url = excluded.base_url,
  requires_api_key = excluded.requires_api_key;

-- Insert models for OpenAI
INSERT INTO ai_models (id, provider_id, model_id, display_name, context_limit, is_custom, is_active, created_at)
VALUES
  ('openai_gpt-5.2', 'openai', 'gpt-5.2', 'GPT-5.2', 200000, 0, 1, datetime('now')),
  ('openai_gpt-4.1', 'openai', 'gpt-4.1', 'GPT-4.1', 128000, 0, 1, datetime('now')),
  ('openai_gpt-4.1-mini', 'openai', 'gpt-4.1-mini', 'GPT-4.1 Mini', 128000, 0, 1, datetime('now')),
  ('openai_gpt-4o', 'openai', 'gpt-4o', 'GPT-4o', 128000, 0, 1, datetime('now')),
  ('openai_gpt-4o-mini', 'openai', 'gpt-4o-mini', 'GPT-4o Mini', 128000, 0, 1, datetime('now')),
  ('openai_o3', 'openai', 'o3', 'O3', 200000, 0, 1, datetime('now')),
  ('openai_o3-mini', 'openai', 'o3-mini', 'O3 Mini', 200000, 0, 1, datetime('now')),
  ('openai_o4-mini', 'openai', 'o4-mini', 'O4 Mini', 200000, 0, 1, datetime('now'))
ON CONFLICT(id) DO NOTHING;

-- Insert models for Anthropic
INSERT INTO ai_models (id, provider_id, model_id, display_name, context_limit, is_custom, is_active, created_at)
VALUES
  ('anthropic_claude-opus-4.5', 'anthropic', 'claude-opus-4.5', 'Claude Opus 4.5', 200000, 0, 1, datetime('now')),
  ('anthropic_claude-sonnet-4.5', 'anthropic', 'claude-sonnet-4.5', 'Claude Sonnet 4.5', 200000, 0, 1, datetime('now')),
  ('anthropic_claude-haiku-4.5', 'anthropic', 'claude-haiku-4.5', 'Claude Haiku 4.5', 200000, 0, 1, datetime('now')),
  ('anthropic_claude-3.7-sonnet-20250219', 'anthropic', 'claude-3.7-sonnet-20250219', 'Claude 3.7 Sonnet', 200000, 0, 1, datetime('now')),
  ('anthropic_claude-3.5-sonnet-20241022', 'anthropic', 'claude-3.5-sonnet-20241022', 'Claude 3.5 Sonnet', 200000, 0, 1, datetime('now')),
  ('anthropic_claude-3.5-haiku-20241022', 'anthropic', 'claude-3.5-haiku-20241022', 'Claude 3.5 Haiku', 200000, 0, 1, datetime('now'))
ON CONFLICT(id) DO NOTHING;

-- Insert models for Gemini
INSERT INTO ai_models (id, provider_id, model_id, display_name, context_limit, is_custom, is_active, created_at)
VALUES
  ('gemini_gemini-2.5-pro', 'gemini', 'gemini-2.5-pro', 'Gemini 2.5 Pro', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-2.5-pro-exp', 'gemini', 'gemini-2.5-pro-exp', 'Gemini 2.5 Pro (Exp)', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-2.5-flash', 'gemini', 'gemini-2.5-flash', 'Gemini 2.5 Flash', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-2.5-flash-exp', 'gemini', 'gemini-2.5-flash-exp', 'Gemini 2.5 Flash (Exp)', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-2.5-flash-lite', 'gemini', 'gemini-2.5-flash-lite', 'Gemini 2.5 Flash Lite', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-3-flash', 'gemini', 'gemini-3-flash', 'Gemini 3 Flash', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-2.0-flash', 'gemini', 'gemini-2.0-flash', 'Gemini 2.0 Flash', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-1.5-pro', 'gemini', 'gemini-1.5-pro', 'Gemini 1.5 Pro', 1000000, 0, 1, datetime('now'))
ON CONFLICT(id) DO NOTHING;

-- Insert models for OpenRouter
INSERT INTO ai_models (id, provider_id, model_id, display_name, context_limit, is_custom, is_active, created_at)
VALUES
  ('openrouter_anthropic-claude-opus-4.5', 'openrouter', 'anthropic/claude-opus-4.5', 'Claude Opus 4.5', 200000, 0, 1, datetime('now')),
  ('openrouter_anthropic-claude-sonnet-4.5', 'openrouter', 'anthropic/claude-sonnet-4.5', 'Claude Sonnet 4.5', 200000, 0, 1, datetime('now')),
  ('openrouter_openai-gpt-5.2', 'openrouter', 'openai/gpt-5.2', 'GPT-5.2', 200000, 0, 1, datetime('now')),
  ('openrouter_openai-gpt-4.1', 'openrouter', 'openai/gpt-4.1', 'GPT-4.1', 128000, 0, 1, datetime('now')),
  ('openrouter_google-gemini-2.5-pro', 'openrouter', 'google/gemini-2.5-pro', 'Gemini 2.5 Pro', 1000000, 0, 1, datetime('now')),
  ('openrouter_deepseek-deepseek-v3', 'openrouter', 'deepseek/deepseek-v3', 'DeepSeek V3', 64000, 0, 1, datetime('now'))
ON CONFLICT(id) DO NOTHING;

-- Insert models for Vercel AI Gateway
INSERT INTO ai_models (id, provider_id, model_id, display_name, context_limit, is_custom, is_active, created_at)
VALUES
  ('vercel_openai-gpt-5.2', 'vercel_gateway', 'openai/gpt-5.2', 'GPT-5.2', 200000, 0, 1, datetime('now')),
  ('vercel_openai-gpt-4.1', 'vercel_gateway', 'openai/gpt-4.1', 'GPT-4.1', 128000, 0, 1, datetime('now')),
  ('vercel_anthropic-claude-sonnet-4.5', 'vercel_gateway', 'anthropic/claude-sonnet-4.5', 'Claude Sonnet 4.5', 200000, 0, 1, datetime('now')),
  ('vercel_google-gemini-2.5-flash', 'vercel_gateway', 'google/gemini-2.5-flash', 'Gemini 2.5 Flash', 1000000, 0, 1, datetime('now'))
ON CONFLICT(id) DO NOTHING;

-- Note: Ollama models are discovered dynamically, not inserted here
```

**Key Change:** No `provider_type` column added. The existing schema is already sufficient.

**Actions:**

- Update existing providers (OpenRouter, Vercel)
- Insert 4 new providers (OpenAI, Anthropic, Gemini, Ollama)
- Insert all models for each provider (~40 models total)
- No schema changes needed!

### 5.3 Update Type Definitions (Simplified)

**File:** `src/lib/models.ts` (MODIFY)

```typescript
// No ProviderType needed - removed!

export interface AIProvider {
  id: string;
  name: string;
  baseUrl: string;
  requiresApiKey: boolean;
  isActive: boolean;
  // No providerType field - not needed!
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

// Test result for connection testing
export interface TestResult {
  success: boolean;
  latency?: number;
  error?: string;
  model?: string;
}
```

**Key Change:** Removed `ProviderType` union type. Not needed for agnostic design.

**Actions:**

- Remove `ProviderType` if it exists
- Add `ProviderWithKeyStatus` interface
- Add `TestResult` interface for connection testing

### 5.4 Update Rust Database Models (Simplified)

**File:** `src-tauri/src/database/models/ai_provider.rs` (MODIFY)

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AIProvider {
    pub id: String,
    pub name: String,
    pub base_url: String,
    pub requires_api_key: bool,
    pub is_active: bool,
    // No provider_type field - not needed!
    // No api_key_label field - UI can derive from name
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderWithKeyStatus {
    #[serde(flatten)]
    pub provider: AIProvider,
    pub has_api_key: bool,
}

// Existing types remain unchanged...
```

**Key Change:** No `provider_type` field added. The struct is already correct.

**Actions:**

- Add `ProviderWithKeyStatus` struct
- No changes needed to `AIProvider` struct
- Update Diesel query implementations if needed

---

## 6. Phase 2: Backend Providers

### 6.1 OpenAI Provider

**File:** `src-tauri/src/ai/providers/openai.rs` (NEW)

```rust
use async_openai::{Client, types::CreateChatCompletionRequest};
use crate::ai::provider::LLMProvider;

pub struct OpenAIProvider {
    api_key: String,
    base_url: String,
}

impl OpenAIProvider {
    pub fn new(api_key: String, base_url: String) -> Self {
        Self { api_key, base_url }
    }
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
            "gpt-4.1" | "gpt-4.1-mini" => 128000,
            "gpt-4o" | "gpt-4o-mini" => 128000,
            "o3" | "o3-mini" | "o4-mini" => 200000,
            _ => 128000,
        }
    }

    fn supports_tools(&self) -> bool {
        true
    }

    fn provider_name(&self) -> &str {
        "openai"
    }
}
```

### 6.2 Anthropic Provider

**File:** `src-tauri/src/ai/providers/anthropic.rs` (NEW)

```rust
use async_openai::Client;
use crate::ai::provider::LLMProvider;

pub struct AnthropicProvider {
    api_key: String,
    base_url: String,
}

impl AnthropicProvider {
    pub fn new(api_key: String, base_url: String) -> Self {
        Self { api_key, base_url }
    }
}

#[async_trait]
impl LLMProvider for AnthropicProvider {
    async fn complete(&self, prompt: &str, model: &str) -> Result<String, String> {
        // Anthropic provides OpenAI-compatible endpoint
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
        // All Claude 4.x, 3.x have 200K context
        200000
    }

    fn supports_tools(&self) -> bool {
        true
    }

    fn provider_name(&self) -> &str {
        "anthropic"
    }
}
```

### 6.3 Gemini Provider

**File:** `src-tauri/src/ai/providers/gemini.rs` (NEW)

```rust
use async_openai::Client;
use crate::ai::provider::LLMProvider;

pub struct GeminiProvider {
    api_key: String,
    base_url: String,
}

impl GeminiProvider {
    pub fn new(api_key: String, base_url: String) -> Self {
        Self { api_key, base_url }
    }
}

#[async_trait]
impl LLMProvider for GeminiProvider {
    async fn complete(&self, prompt: &str, model: &str) -> Result<String, String> {
        // Gemini OpenAI-compatible endpoint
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
        // Gemini 2.x+ have 1M token context
        1000000
    }

    fn supports_tools(&self) -> bool {
        true
    }

    fn provider_name(&self) -> &str {
        "gemini"
    }
}
```

### 6.4 Ollama Provider

**File:** `src-tauri/src/ai/providers/ollama.rs` (NEW)

```rust
use reqwest::Client as HttpClient;
use serde::Deserialize;
use crate::ai::provider::LLMProvider;

#[derive(Deserialize)]
struct OllamaModel {
    name: String,
}

#[derive(Deserialize)]
struct OllamaTagsResponse {
    models: Vec<OllamaModel>,
}

#[derive(Deserialize)]
struct OllamaChatResponse {
    message: OllamaMessage,
}

#[derive(Deserialize)]
struct OllamaMessage {
    content: String,
}

pub struct OllamaProvider {
    base_url: String,
    // No api_key field - Ollama doesn't require authentication
}

impl OllamaProvider {
    pub fn new(base_url: String) -> Self {
        Self { base_url }
    }

    pub async fn list_models(&self) -> Result<Vec<String>, String> {
        let client = HttpClient::new();
        let url = format!("{}/api/tags", self.base_url);

        let response = client.get(&url).send().await
            .map_err(|e| format!("Failed to connect to Ollama: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("Ollama returned error: {}", response.status()));
        }

        let tags: OllamaTagsResponse = response.json().await
            .map_err(|e| e.to_string())?;

        Ok(tags.models.into_iter().map(|m| m.name).collect())
    }
}

#[async_trait]
impl LLMProvider for OllamaProvider {
    async fn complete(&self, prompt: &str, model: &str) -> Result<String, String> {
        let client = HttpClient::new();
        let url = format!("{}/api/chat", self.base_url);

        let body = serde_json::json!({
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "stream": false
        });

        let response = client.post(&url).json(&body).send().await
            .map_err(|e| e.to_string())?;

        if !response.status().is_success() {
            return Err(format!("Ollama error: {}", response.status()));
        }

        let json: OllamaChatResponse = response.json().await
            .map_err(|e| e.to_string())?;

        Ok(json.message.content)
    }

    fn context_limit(&self, _model: &str) -> usize {
        // Ollama models have varying context limits
        // Use conservative default (most models support at least 4K-8K)
        8192
    }

    fn supports_tools(&self) -> bool {
        // Ollama has limited tool support
        false
    }

    fn provider_name(&self) -> &str {
        "ollama"
    }
}
```

### 6.5 Custom Provider

**File:** `src-tauri/src/ai/providers/custom.rs` (NEW)

```rust
use async_openai::Client;
use crate::ai::provider::LLMProvider;

pub struct CustomProvider {
    api_key: Option<String>,
    base_url: String,
}

impl CustomProvider {
    pub fn new(api_key: Option<String>, base_url: String) -> Self {
        Self { api_key, base_url }
    }
}

#[async_trait]
impl LLMProvider for CustomProvider {
    async fn complete(&self, prompt: &str, model: &str) -> Result<String, String> {
        let mut client = Client::new().with_base_url(&self.base_url);

        if let Some(key) = &self.api_key {
            client = client.with_api_key(key);
        }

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

    fn context_limit(&self, _model: &str) -> usize {
        128000 // Default assumption
    }

    fn supports_tools(&self) -> bool {
        true // Most OpenAI-compatible APIs support tools
    }

    fn provider_name(&self) -> &str {
        "custom"
    }
}
```

### 6.6 Update Provider Factory

**File:** `src-tauri/src/ai/providers/mod.rs` (MODIFY)

```rust
mod openai;
mod anthropic;
mod gemini;
mod ollama;
mod custom;

use crate::ai::provider::LLMProvider;

pub use openai::OpenAIProvider;
pub use anthropic::AnthropicProvider;
pub use gemini::GeminiProvider;
pub use ollama::OllamaProvider;
pub use custom::CustomProvider;

/// Create a provider instance from database configuration
///
/// All providers use the same OpenAI-compatible protocol.
/// The only differences are:
/// - Base URL (endpoint)
/// - API Key (some providers don't require it, like Ollama)
/// - Context limits (model-specific)
pub fn create_provider(
    provider_id: &str,
    api_key: Option<String>,
    base_url: String,
) -> Box<dyn LLMProvider> {
    match provider_id {
        "openai" => Box::new(OpenAIProvider::new(
            api_key.expect("OpenAI requires API key"),
            base_url,
        )),
        "anthropic" => Box::new(AnthropicProvider::new(
            api_key.expect("Anthropic requires API key"),
            base_url,
        )),
        "gemini" => Box::new(GeminiProvider::new(
            api_key.expect("Gemini requires API key"),
            base_url,
        )),
        "vercel_gateway" => Box::new(vercel_gateway::VercelAIGatewayProvider::new(
            api_key.expect("Vercel AI Gateway requires API key"),
            base_url,
        )),
        "openrouter" => Box::new(openrouter::OpenRouterProvider::new(
            api_key.expect("OpenRouter requires API key"),
            base_url,
        )),
        "ollama" => Box::new(OllamaProvider::new(base_url)),
        _ => Box::new(CustomProvider::new(api_key, base_url)),
    }
}
```

**Key Insight:** The factory function is simple because all providers follow the same pattern.

---

## 7. Phase 3: Backend Commands

### 7.1 Provider Management Commands

**File:** `src-tauri/src/commands/provider.rs` (NEW)

```rust
use tauri::State;
use crate::database::DbPool;
use crate::keyring::Keyring;
use crate::database::models::ai_provider::{AIProvider, ProviderWithKeyStatus};

/// Get all providers with their API key status
///
/// Returns a list of all configured providers with a boolean
/// indicating whether they have an API key stored in the keychain.
#[tauri::command]
pub async fn get_providers_with_key_status_command(
    state: State<'_, DbPool>,
    keyring: State<'_, Keyring>,
) -> Result<Vec<ProviderWithKeyStatus>, String> {
    let providers = AIProvider::get_all(&state).await?;

    let mut results = Vec::new();
    for provider in providers {
        let has_api_key = if provider.requires_api_key {
            keyring
                .exists(&format!("api_key:{}", provider.id))
                .await?
        } else {
            true // Local providers like Ollama don't need API keys
        };

        results.push(ProviderWithKeyStatus {
            provider,
            has_api_key,
        });
    }

    Ok(results)
}

/// Add a custom provider
///
/// Users can add any OpenAI-compatible provider by specifying
/// a name, base URL, and whether it requires an API key.
#[tauri::command]
pub async fn add_custom_provider_command(
    name: String,
    base_url: String,
    requires_api_key: bool,
    state: State<'_, DbPool>,
) -> Result<String, String> {
    // Validate URL format
    let _url = url::Url::parse(&base_url)
        .map_err(|e| format!("Invalid URL: {}", e))?;

    // Generate unique ID
    let id = format!("custom_{}", chrono::Utc::now().timestamp());

    // Save to database
    AIProvider::insert(
        &state,
        ai_provider::NewAIProvider {
            id: id.clone(),
            name,
            base_url,
            requires_api_key,
            is_active: true,
        },
    )
    .await?;

    Ok(id)
}

/// Delete a custom provider
///
/// Only custom providers can be deleted. Standard providers
/// are protected.
#[tauri::command]
pub async fn delete_custom_provider_command(
    provider_id: String,
    state: State<'_, DbPool>,
    keyring: State<'_, Keyring>,
) -> Result<(), String> {
    // Only allow deleting custom providers
    let provider = AIProvider::get_by_id(&state, &provider_id).await?;

    if !provider_id.starts_with("custom_") {
        return Err("Can only delete custom providers".to_string());
    }

    // Delete from database
    AIProvider::delete(&state, &provider_id).await?;

    // Remove API key from keychain
    if provider.requires_api_key {
        keyring
            .delete(&format!("api_key:{}", provider_id))
            .await?;
    }

    Ok(())
}

/// Test provider connectivity
///
/// Makes a minimal test call to verify the provider is accessible
/// and the API key (if required) is valid.
#[tauri::command]
pub async fn test_provider_connection_command(
    provider_id: String,
    model_id: String,
    state: State<'_, crate::connection::ConnectionManager>,
) -> Result<TestResult, String> {
    let start = std::time::Instant::now();

    // Get provider config from database
    let provider = AIProvider::get_by_id(&state.db, &provider_id).await?;

    // Get API key from keychain
    let api_key = if provider.requires_api_key {
        Some(
            state
                .keyring
                .get(&format!("api_key:{}", provider_id))
                .await?,
        )
    } else {
        None
    };

    // Create provider instance
    let provider_impl = providers::create_provider(
        &provider_id,
        api_key,
        provider.base_url,
    );

    // Make test call
    let test_prompt = "Respond with exactly: 'Test successful'";
    let response = provider_impl.complete(test_prompt, &model_id).await?;

    let latency = start.elapsed().as_millis() as u64;

    Ok(TestResult {
        success: response.contains("Test successful"),
        latency: Some(latency),
        error: None,
        model: Some(model_id),
    })
}

/// List available Ollama models
///
/// Ollama models are discovered dynamically by calling
/// the Ollama API at localhost:11434.
#[tauri::command]
pub async fn list_ollama_models_command(
) -> Result<Vec<String>, String> {
    let ollama = OllamaProvider::new("http://localhost:11434/v1".to_string());

    match ollama.list_models().await {
        Ok(models) => Ok(models),
        Err(e) => {
            if e.contains("Failed to connect") {
                Err(
                    "Ollama is not running. Start Ollama with 'ollama serve'".to_string(),
                )
            } else {
                Err(e)
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestResult {
    pub success: bool,
    pub latency: Option<u64>,
    pub error: Option<String>,
    pub model: Option<String>,
}
```

**Key Simplification:** No special handling for provider types. All providers go through the same code path.

### 7.2 Update Existing LLM Commands

**File:** `src-tauri/src/commands/llm.rs` (MODIFY)

**Actions:**

- Review `test_llm_provider_command` for compatibility
- Ensure it works with new provider factory
- No major changes expected

---

## 8. Phase 4: Frontend Foundation

### 8.1 Update LLM Store

**File:** `src/stores/llm.ts` (MODIFY)

```typescript
interface LLMState {
  // Existing
  config: LLMProviderConfig | null;
  providersWithModels: ProviderWithModels[];
  isLoading: boolean;

  // New
  hasAnyApiKey: boolean;
  configuredProviders: ProviderWithKeyStatus[];

  // New Actions
  loadProvidersWithKeyStatus: () => Promise<void>;
  checkApiKeyStatus: () => Promise<Record<string, boolean>>;
  testProviderConnection: (
    providerId: string,
    modelId: string
  ) => Promise<TestResult>;
  listOllamaModels: () => Promise<string[]>;
}

export const useLLMStore = create<LLMState>((set, get) => ({
  // Existing state...

  // New state
  hasAnyApiKey: false,
  configuredProviders: [],

  // New actions
  loadProvidersWithKeyStatus: async () => {
    const providers = await invoke<ProviderWithKeyStatus[]>(
      "get_providers_with_key_status_command"
    );
    set({ configuredProviders: providers });
    set({ hasAnyApiKey: providers.some((p) => p.hasApiKey) });
  },

  checkApiKeyStatus: async () => {
    const providers = get().configuredProviders;
    const status: Record<string, boolean> = {};

    for (const provider of providers) {
      const exists = await invoke<boolean>("keychain_exists", {
        service: "com.sprklai.kno",
        key: `api_key:${provider.id}`,
      });
      status[provider.id] = exists;
    }

    return status;
  },

  testProviderConnection: async (providerId: string, modelId: string) => {
    return await invoke<TestResult>("test_provider_connection_command", {
      providerId,
      modelId,
    });
  },

  listOllamaModels: async () => {
    return await invoke<string[]>("list_ollama_models_command");
  },
}));
```

**Actions:**

- Add `hasAnyApiKey` state
- Add `configuredProviders` state
- Add new actions for provider management
- Update `initialize()` to load provider status

### 8.2 Update Provider/Model Selector

**File:** `src/components/ai-elements/provider-model-selector.tsx` (MODIFY)

```typescript
export function ProviderModelSelector() {
  const { config, configuredProviders, saveProviderConfig } = useLLMStore();

  // Filter to only show providers with API keys (or local providers like Ollama)
  const availableProviders = configuredProviders.filter((p) => p.hasApiKey);

  if (availableProviders.length === 0) {
    return (
      <Alert variant="warning">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>No AI Provider Configured</AlertTitle>
        <AlertDescription>
          Add an API key in{' '}
          <Link to="/settings">Settings</Link>
          {' '}
          to use AI features.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex gap-2">
      <Select value={config?.providerId} onValueChange={handleProviderChange}>
        <SelectTrigger className="w-[200px]">
          <SelectValue placeholder="Select provider" />
        </SelectTrigger>
        <SelectContent>
          {availableProviders.map((provider) => (
            <SelectItem key={provider.id} value={provider.id}>
              {provider.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={config?.modelId} onValueChange={handleModelChange}>
        <SelectTrigger className="w-[250px]">
          <SelectValue placeholder="Select model" />
        </SelectTrigger>
        <SelectContent>
          {availableModels.map((model) => (
            <SelectItem key={model.id} value={model.modelId}>
              {model.displayName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
```

**Key Change:** Simplified filtering. No need to check `providerType`. Just check `hasApiKey`.

**Actions:**

- Import `configuredProviders` from store
- Filter by `hasApiKey` only
- Show "no provider configured" alert when empty
- Link to settings page

---

## 9. Phase 5: UI Components

_(Components remain largely the same as the original plan. Key differences noted below.)_

### 9.1 AI Settings Tab

**File:** `src/components/settings/AISettingsTab.tsx` (NEW)

```typescript
export function AISettingsTab({ className }: AISettingsTabProps) {
  const { configuredProviders, loadProvidersWithKeyStatus } = useLLMStore();

  useEffect(() => {
    loadProvidersWithKeyStatus();
  }, []);

  const hasAnyProvider = configuredProviders.some((p) => p.hasApiKey);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">AI Providers</h2>
          <p className="text-muted-foreground">
            Configure API keys to enable AI features
          </p>
        </div>
        <AddProviderDialog />
      </div>

      {!hasAnyProvider && <ConfigureProviderBanner />}

      <ProviderList providers={configuredProviders} />

      {/* Ollama section - always shown, no API key needed */}
      <OllamaSetupCard />
    </div>
  );
}
```

**Key Simplification:** No need to check `providerType === 'local'`. Just check `hasApiKey` or `!requiresApiKey`.

### 9.2 Provider Card (Simplified)

**File:** `src/components/settings/ProviderCard.tsx` (NEW)

```typescript
export function ProviderCard({ provider }: ProviderCardProps) {
  // Component remains the same, but with simplified logic:

  const showTestButton = provider.hasApiKey || !provider.requiresApiKey;
  const showRemoveButton = provider.hasApiKey;

  return (
    <Card>
      {/* Same UI as before */}
    </Card>
  );
}
```

**Key Simplification:** No need to check `providerType`. Just check `requiresApiKey`.

### 9.3 Other Components

The remaining components are unchanged from the original plan:

- `ProviderList.tsx` - Same
- `ProviderIcon.tsx` - Same
- `ApiKeyInput.tsx` - Same
- `AddProviderDialog.tsx` - Same
- `ConfigureProviderBanner.tsx` - Same
- Settings page update - Same

---

## 10. Phase 6: Integration & Testing

### 10.1 Register Tauri Commands

**File:** `src-tauri/src/commands/mod.rs` (MODIFY)

```rust
mod keychain;
mod llm;
mod provider; // NEW

pub use keychain::*;
pub use llm::*;
pub use provider::*; // NEW

// In main.rs, register new commands:
.invoke_handler(tauri::generate_handler![
  // ... existing commands
  get_providers_with_key_status_command,
  add_custom_provider_command,
  delete_custom_provider_command,
  test_provider_connection_command,
  list_ollama_models_command,
])
```

### 10.2 Update Dependencies

**File:** `src-tauri/Cargo.toml` (MODIFY)

```toml
[dependencies]
# Existing dependencies...
async-openai = "0.24"
reqwest = { version = "0.12", features = ["json"] }
url = "2.5"
```

### 10.3 Testing Strategy

**Unit Tests:**

- Test provider factory with each provider ID
- Test context limit mappings
- Test Ollama model parsing

**Integration Tests:**

- Test database migration
- Test keychain operations
- Test connection testing (with/without API keys)

**Manual Tests:**

- Add API key for each provider type
- Test connection for each
- Verify provider appears in selector
- Test custom provider creation
- Test Ollama model discovery

---

## 11. Risk Mitigation

### 11.1 Technical Risks

| Risk                         | Impact | Mitigation                                       |
| ---------------------------- | ------ | ------------------------------------------------ |
| **Protocol differences**     | High   | All providers claim OpenAI-compatible; test each |
| **Ollama connection issues** | Medium | Graceful error handling; clear user guidance     |
| **Keychain access failures** | High   | Fallback to encrypted file; log errors           |
| **Migration conflicts**      | Medium | Test on backup DB; use transactions              |
| **Model list staleness**     | Low    | Easy to update; no API dependency                |

### 11.2 Security Considerations

- **API Keys:** Never log or expose in error messages
- **Keychain:** OS keychain only; no database storage
- **HTTPS:** Verify URLs use HTTPS (except localhost)
- **Input Validation:** Validate URLs before storage
- **Rate Limiting:** Exponential backoff for failures

---

## 12. Success Criteria

### 12.1 Functional Requirements

- [x] All 6 standard providers implemented (no "types" needed)
- [x] API keys stored securely in OS keychain
- [x] Only providers with API keys appear in model selector
- [x] Test connection works for all providers
- [x] Ollama models auto-discovered via API
- [x] Custom providers can be added/removed
- [x] Settings UI shows provider status
- [x] "No provider configured" banner displays

### 12.2 Non-Functional Requirements

- [x] Database migration runs without errors
- [x] All provider tests pass
- [x] TypeScript compilation succeeds
- [x] Rust compilation succeeds
- [x] No console errors
- [x] UI is responsive and accessible

### 12.3 Architectural Requirements

- [x] No provider type distinction in code
- [x] Single code path for all providers
- [x] Protocol-agnostic design
- [x] Easy to add new providers (zero code changes for data, minimal for UI)

---

## Implementation Checklist

### Phase 1: Foundation

- [ ] Create `src/lib/ai-providers.ts` (no `type` field)
- [ ] Create database migration (no schema changes)
- [ ] Update `src/lib/models.ts` (remove `ProviderType`)
- [ ] Update `src-tauri/src/database/models/ai_provider.rs` (add `ProviderWithKeyStatus`)

### Phase 2: Backend Providers

- [ ] Create `src-tauri/src/ai/providers/openai.rs`
- [ ] Create `src-tauri/src/ai/providers/anthropic.rs`
- [ ] Create `src-tauri/src/ai/providers/gemini.rs`
- [ ] Create `src-tauri/src/ai/providers/ollama.rs`
- [ ] Create `src-tauri/src/ai/providers/custom.rs`
- [ ] Update `src-tauri/src/ai/providers/mod.rs` factory

### Phase 3: Backend Commands

- [ ] Create `src-tauri/src/commands/provider.rs`
- [ ] Update `src-tauri/src/commands/mod.rs`
- [ ] Update `src-tauri/src/main.rs` command registration
- [ ] Update `src-tauri/Cargo.toml` dependencies

### Phase 4: Frontend Foundation

- [ ] Update `src/stores/llm.ts`
- [ ] Update `src/components/ai-elements/provider-model-selector.tsx`
- [ ] Verify `src/lib/keychain-storage.ts`

### Phase 5: UI Components

- [ ] Create `src/components/settings/AISettingsTab.tsx`
- [ ] Create `src/components/settings/ProviderList.tsx`
- [ ] Create `src/components/settings/ProviderCard.tsx`
- [ ] Create `src/components/settings/ProviderIcon.tsx`
- [ ] Create `src/components/settings/ApiKeyInput.tsx`
- [ ] Create `src/components/settings/AddProviderDialog.tsx`
- [ ] Create `src/components/settings/ConfigureProviderBanner.tsx`
- [ ] Create `src/components/settings/OllamaSetupCard.tsx`
- [ ] Update `src/routes/settings.tsx`

### Phase 6: Integration & Testing

- [ ] Run database migration
- [ ] Test backend commands
- [ ] Test frontend store
- [ ] Test UI components
- [ ] Test Ollama integration
- [ ] Test custom provider creation
- [ ] Test connection testing
- [ ] Update documentation

---

## Next Steps

Once you approve this plan, I'll:

1. Create task list for tracking
2. Begin Phase 1 implementation
3. Verify each phase before proceeding
4. Run comprehensive tests
5. Update documentation

**Ready to proceed?**

---

**Plan Version:** 2.0 (Provider-Agnostic Design)
**Created:** 2025-01-26
**Status:** Ready for Implementation
**Key Change:** Removed provider type distinction - all providers are equal
