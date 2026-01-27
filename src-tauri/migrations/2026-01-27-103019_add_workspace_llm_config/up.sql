-- Add LLM configuration columns to workspaces table
-- NULL values mean "use global setting"
ALTER TABLE workspaces ADD COLUMN llm_provider_id TEXT;
ALTER TABLE workspaces ADD COLUMN llm_model_id TEXT;
