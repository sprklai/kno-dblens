-- Revert explanations table
DROP INDEX idx_explanations_fingerprint;
DROP INDEX idx_explanations_workspace_entity;
DROP TABLE explanations;
