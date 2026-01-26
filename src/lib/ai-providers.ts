/**
 * AI Provider Definitions
 *
 * Provider-agnostic design where all providers use OpenAI-compatible endpoints.
 * The only differences between providers are:
 * - Base URL (endpoint)
 * - API Key requirement (some don't require it, like Ollama)
 * - Model list (provider-specific, imported from ai-models.ts)
 *
 * To add/update models: Edit src/lib/ai-models.ts
 */

import {
  OPENAI_MODELS,
  ANTHROPIC_MODELS,
  GEMINI_MODELS,
  OPENROUTER_MODELS,
  VERCEL_GATEWAY_MODELS,
  OLLAMA_MODELS,
} from "./ai-models";

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  requiresApiKey: boolean;
  models: string[];
}

/**
 * Standard AI providers with their base URLs and model lists
 *
 * Note: All providers use OpenAI-compatible protocol. The "type" distinction
 * (direct, gateway, local) is only for documentation - not used in code.
 */
export const STANDARD_PROVIDERS: Record<string, ProviderConfig> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    requiresApiKey: true,
    models: OPENAI_MODELS,
  },

  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    requiresApiKey: true,
    models: ANTHROPIC_MODELS,
  },

  gemini: {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    requiresApiKey: true,
    models: GEMINI_MODELS,
  },

  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    requiresApiKey: true,
    models: OPENROUTER_MODELS,
  },

  vercel_gateway: {
    id: "vercel_gateway",
    name: "Vercel AI Gateway",
    baseUrl: "https://ai-gateway.vercel.sh/v1",
    requiresApiKey: true,
    models: VERCEL_GATEWAY_MODELS,
  },

  ollama: {
    id: "ollama",
    name: "Ollama (Local)",
    baseUrl: "http://localhost:11434/v1",
    requiresApiKey: false,
    models: OLLAMA_MODELS, // Discovered via Ollama's GET /api/tags
  },
};

/**
 * Get models for a specific provider
 */
export function getModelsForProvider(providerId: string): string[] {
  return STANDARD_PROVIDERS[providerId]?.models || [];
}

/**
 * Check if provider is local (doesn't require API key)
 */
export function isLocalProvider(providerId: string): boolean {
  const provider = STANDARD_PROVIDERS[providerId];
  return provider ? !provider.requiresApiKey : false;
}

/**
 * Get base URL for a provider
 */
export function getProviderBaseUrl(providerId: string): string {
  return STANDARD_PROVIDERS[providerId]?.baseUrl || "";
}
