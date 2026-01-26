-- Add extended AI providers (OpenAI, Anthropic, Gemini, Ollama)
--
-- This migration adds the remaining standard AI providers to the existing
-- ai_providers and ai_models tables. No schema changes are needed because
-- all providers use the same OpenAI-compatible protocol.
--
-- Provider-Agnostic Design:
-- - No provider_type column needed (all providers are identical at protocol level)
-- - Only differences are base_url and requires_api_key flag
-- - Model ID format is just a string convention

-- Update existing providers to match our naming
UPDATE ai_providers SET
  name = 'OpenRouter',
  base_url = 'https://openrouter.ai/api/v1',
  requires_api_key = 1
WHERE id = 'openrouter';

UPDATE ai_providers SET
  name = 'Vercel AI Gateway',
  base_url = 'https://ai-gateway.vercel.sh/v1',
  requires_api_key = 1
WHERE id = 'vercel-ai-gateway';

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
  ('gemini_gemini-3-flash-exp', 'gemini', 'gemini-3-flash-exp', 'Gemini 3 Flash (Exp)', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-2.0-flash', 'gemini', 'gemini-2.0-flash', 'Gemini 2.0 Flash', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-2.0-flash-exp', 'gemini', 'gemini-2.0-flash-exp', 'Gemini 2.0 Flash (Exp)', 1000000, 0, 1, datetime('now')),
  ('gemini_gemini-1.5-pro', 'gemini', 'gemini-1.5-pro', 'Gemini 1.5 Pro', 1000000, 0, 1, datetime('now'))
ON CONFLICT(id) DO NOTHING;

-- Insert additional models for OpenRouter
INSERT OR IGNORE INTO ai_models (id, provider_id, model_id, display_name, context_limit, is_custom, is_active, created_at)
VALUES
  ('openrouter_anthropic-claude-opus-4.5', 'openrouter', 'anthropic/claude-opus-4.5', 'Claude Opus 4.5', 200000, 0, 1, datetime('now')),
  ('openrouter_anthropic-claude-sonnet-4.5', 'openrouter', 'anthropic/claude-sonnet-4.5', 'Claude Sonnet 4.5', 200000, 0, 1, datetime('now')),
  ('openrouter_anthropic-claude-haiku-4.5', 'openrouter', 'anthropic/claude-haiku-4.5', 'Claude Haiku 4.5', 200000, 0, 1, datetime('now')),
  ('openrouter_anthropic-claude-3.7-sonnet-20250219', 'openrouter', 'anthropic/claude-3.7-sonnet-20250219', 'Claude 3.7 Sonnet', 200000, 0, 1, datetime('now')),
  ('openrouter_openai-gpt-5.2', 'openrouter', 'openai/gpt-5.2', 'GPT-5.2', 200000, 0, 1, datetime('now')),
  ('openrouter_openai-gpt-4.1', 'openrouter', 'openai/gpt-4.1', 'GPT-4.1', 128000, 0, 1, datetime('now')),
  ('openrouter_openai-gpt-4.1-mini', 'openrouter', 'openai/gpt-4.1-mini', 'GPT-4.1 Mini', 128000, 0, 1, datetime('now')),
  ('openrouter_openai-gpt-4o', 'openrouter', 'openai/gpt-4o', 'GPT-4o', 128000, 0, 1, datetime('now')),
  ('openrouter_openai-o3-mini', 'openrouter', 'openai/o3-mini', 'O3 Mini', 200000, 0, 1, datetime('now')),
  ('openrouter_google-gemini-2.5-pro', 'openrouter', 'google/gemini-2.5-pro', 'Gemini 2.5 Pro', 1000000, 0, 1, datetime('now')),
  ('openrouter_google-gemini-2.5-flash', 'openrouter', 'google/gemini-2.5-flash', 'Gemini 2.5 Flash', 1000000, 0, 1, datetime('now')),
  ('openrouter_google-gemini-3-flash', 'openrouter', 'google/gemini-3-flash', 'Gemini 3 Flash', 1000000, 0, 1, datetime('now')),
  ('openrouter_google-gemini-2.0-flash', 'openrouter', 'google/gemini-2.0-flash', 'Gemini 2.0 Flash', 1000000, 0, 1, datetime('now')),
  ('openrouter_deepseek-deepseek-v3', 'openrouter', 'deepseek/deepseek-v3', 'DeepSeek V3', 64000, 0, 1, datetime('now'));

-- Insert additional models for Vercel AI Gateway
INSERT OR IGNORE INTO ai_models (id, provider_id, model_id, display_name, context_limit, is_custom, is_active, created_at)
VALUES
  ('vercel_openai-gpt-5.2', 'vercel-ai-gateway', 'openai/gpt-5.2', 'GPT-5.2', 200000, 0, 1, datetime('now')),
  ('vercel_openai-gpt-4.1', 'vercel-ai-gateway', 'openai/gpt-4.1', 'GPT-4.1', 128000, 0, 1, datetime('now')),
  ('vercel_openai-gpt-4.1-mini', 'vercel-ai-gateway', 'openai/gpt-4.1-mini', 'GPT-4.1 Mini', 128000, 0, 1, datetime('now')),
  ('vercel_openai-gpt-4o', 'vercel-ai-gateway', 'openai/gpt-4o', 'GPT-4o', 128000, 0, 1, datetime('now')),
  ('vercel_anthropic-claude-sonnet-4.5', 'vercel-ai-gateway', 'anthropic/claude-sonnet-4.5', 'Claude Sonnet 4.5', 200000, 0, 1, datetime('now')),
  ('vercel_anthropic-claude-opus-4.5', 'vercel-ai-gateway', 'anthropic/claude-opus-4.5', 'Claude Opus 4.5', 200000, 0, 1, datetime('now')),
  ('vercel_google-gemini-2.5-flash', 'vercel-ai-gateway', 'google/gemini-2.5-flash', 'Gemini 2.5 Flash', 1000000, 0, 1, datetime('now')),
  ('vercel_google-gemini-2.0-flash', 'vercel-ai-gateway', 'google/gemini-2.0-flash', 'Gemini 2.0 Flash', 1000000, 0, 1, datetime('now')),
  ('vercel_google-gemini-3-flash', 'vercel-ai-gateway', 'google/gemini-3-flash', 'Gemini 3 Flash', 1000000, 0, 1, datetime('now'));

-- Note: Ollama models are discovered dynamically via API, not inserted here
