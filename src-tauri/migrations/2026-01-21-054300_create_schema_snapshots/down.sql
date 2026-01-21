-- Revert schema_snapshots table
DROP INDEX idx_schema_snapshots_fingerprint;
DROP INDEX idx_schema_snapshots_workspace;
DROP TABLE schema_snapshots;
