-- Create explanations table
CREATE TABLE explanations (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    explanation TEXT NOT NULL,
    evidence TEXT,
    confidence REAL,
    fingerprint TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Create indexes for efficient querying
CREATE INDEX idx_explanations_workspace_entity ON explanations(workspace_id, entity_id);
CREATE INDEX idx_explanations_fingerprint ON explanations(fingerprint);
