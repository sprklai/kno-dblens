/**
 * AI Model Lists
 *
 * Model lists for each AI provider. This file is designed to be easily updatable
 * as models are added, removed, or deprecated.
 *
 * To add a new model:
 * 1. Find your provider section below
 * 2. Add the model ID to the array
 * 3. The model will be available immediately (no database changes needed for standard providers)
 *
 * To remove a model:
 * 1. Find and remove the model ID from its provider's array
 * 2. The model will no longer appear in the UI selector
 *
 * Note: For custom providers, models are managed via the settings UI and stored in the database.
 */

/**
 * OpenAI Models
 *
 * Documentation: https://platform.openai.com/docs/models
 *
 * Context limits:
 * - GPT-5.2: 200K tokens
 * - GPT-4.1: 128K tokens
 * - GPT-4o: 128K tokens
 * - O3/O4: 200K tokens
 */
export const OPENAI_MODELS: string[] = [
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
];

/**
 * Anthropic/Claude Models
 *
 * Documentation: https://platform.claude.com/docs/en/about-claude/models/overview
 *
 * Context limits:
 * - Claude 4.x: 200K tokens (all Claude 4 models)
 * - Claude 3.x: 200K tokens (all Claude 3 models)
 */
export const ANTHROPIC_MODELS: string[] = [
  // Claude 4.5 series (latest - Oct/Nov 2025)
  "claude-opus-4.5",
  "claude-sonnet-4.5",
  "claude-haiku-4.5",
  // Claude 3.7 series (hybrid reasoning)
  "claude-3.7-sonnet-20250219",
  // Claude 3.5 series (stable)
  "claude-3.5-sonnet-20241022",
  "claude-3.5-haiku-20241022",
];

/**
 * Google Gemini Models
 *
 * Documentation: https://ai.google.dev/gemini-api/docs/models
 *
 * Context limits:
 * - Gemini 2.5: 1M tokens
 * - Gemini 3.0: 1M tokens
 * - Gemini 2.0: 1M tokens
 * - Gemini 1.5: 1M tokens
 */
export const GEMINI_MODELS: string[] = [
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
];

/**
 * OpenRouter Models
 *
 * Documentation: https://openrouter.ai/models
 *
 * OpenRouter provides access to 100+ models from various providers.
 * Model IDs use the format: {provider}/{model}
 *
 * Note: This list includes popular models only. The full OpenRouter catalog
 * is available at https://openrouter.ai/models
 */
export const OPENROUTER_MODELS: string[] = [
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
];

/**
 * Vercel AI Gateway Models
 *
 * Documentation: https://vercel.com/docs/ai-gateway
 *
 * Vercel AI Gateway provides unified access to multiple providers.
 * Model IDs use the format: {provider}/{model}
 *
 * Note: This is a curated list of popular models. You can add any model
 * that's supported by the underlying providers.
 */
export const VERCEL_GATEWAY_MODELS: string[] = [
  "openai/gpt-5.2",
  "openai/gpt-4.1",
  "anthropic/claude-sonnet-4.5",
  "anthropic/claude-opus-4.5",
  "google/gemini-2.5-flash",
  "google/gemini-2.0-flash",
  "google/gemini-3-flash",
];

/**
 * Ollama Models
 *
 * Documentation: https://ollama.com/library
 *
 * Ollama models are discovered dynamically via Ollama's API:
 * GET http://localhost:11434/api/tags
 *
 * This array is intentionally empty. Models are loaded at runtime based on
 * what the user has installed locally.
 *
 * To add models to Ollama, run:
 *   ollama pull <model-name>
 *
 * Popular models:
 *   - llama3
 *   - llama2
 *   - mistral
 *   - codellama
 *   - deepseek-coder
 */
export const OLLAMA_MODELS: string[] = [];
