-- Create user_annotations table
CREATE TABLE user_annotations (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    annotation TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Create index for efficient querying
CREATE INDEX idx_annotations_workspace_entity ON user_annotations(workspace_id, entity_id);
