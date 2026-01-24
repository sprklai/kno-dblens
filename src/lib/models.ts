/**
 * Centralized AI model definitions for the application.
 * All model configurations should be imported from this file.
 */

export interface ModelOption {
  value: string;
  label: string;
  provider: string;
}

/**
 * Available AI models across all providers.
 * Default model: google/gemini-3-flash
 */
export const AVAILABLE_MODELS: ModelOption[] = [
  { value: "openai/gpt-4o", label: "GPT-4o", provider: "openai" },
  { value: "openai/gpt-4", label: "GPT-4", provider: "openai" },
  { value: "openai/gpt-3.5-turbo", label: "GPT-3.5 Turbo", provider: "openai" },
  { value: "anthropic/claude-opus-4.5", label: "Claude Opus 4.5", provider: "anthropic" },
  { value: "anthropic/claude-sonnet-4.5", label: "Claude Sonnet 4.5", provider: "anthropic" },
  { value: "anthropic/claude-haiku-4.5", label: "Claude Haiku 4.5", provider: "anthropic" },
  { value: "google/gemini-3-flash", label: "Gemini 3 Flash", provider: "google" },
  { value: "xai/grok-code-fast-1", label: "Grok Code Fast", provider: "xai" },
];

/**
 * Default model to use when none is specified.
 */
export const DEFAULT_MODEL = "google/gemini-3-flash";

/**
 * Map of model IDs to short display names for UI.
 */
export const MODEL_SHORT_NAMES: Record<string, string> = {
  "anthropic/claude-sonnet-4.5": "Claude Sonnet",
  "anthropic/claude-haiku-4.5": "Claude Haiku",
  "anthropic/claude-opus-4.5": "Claude Opus",
  "openai/gpt-4o": "GPT-4o",
  "openai/gpt-4": "GPT-4",
  "openai/gpt-3.5-turbo": "GPT-3.5 Turbo",
  "google/gemini-3-flash": "Gemini 3 Flash",
  "xai/grok-code-fast-1": "Grok Code Fast",
};

/**
 * Provider display names.
 */
export const PROVIDER_NAMES: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google",
  xai: "xAI",
};

/**
 * Get short display name for a model ID.
 */
export function getModelShortName(modelId: string): string {
  return MODEL_SHORT_NAMES[modelId] || modelId.split("/").pop() || modelId;
}

/**
 * Get provider display name from model ID.
 */
export function getProviderName(modelId: string): string {
  const provider = modelId.split("/")[0];
  return PROVIDER_NAMES[provider] || provider.charAt(0).toUpperCase() + provider.slice(1);
}
