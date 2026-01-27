-- Remove LLM configuration columns from workspaces table
ALTER TABLE workspaces DROP COLUMN llm_model_id;
ALTER TABLE workspaces DROP COLUMN llm_provider_id;
