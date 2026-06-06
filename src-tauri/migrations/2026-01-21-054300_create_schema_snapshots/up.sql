-- Create schema_snapshots table
CREATE TABLE schema_snapshots (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    snapshot_data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Create indexes for efficient querying
CREATE INDEX idx_schema_snapshots_workspace ON schema_snapshots(workspace_id);
CREATE INDEX idx_schema_snapshots_fingerprint ON schema_snapshots(fingerprint);
