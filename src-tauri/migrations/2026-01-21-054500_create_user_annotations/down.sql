-- Revert user_annotations table
DROP INDEX idx_annotations_workspace_entity;
DROP TABLE user_annotations;
