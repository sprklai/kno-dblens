use diesel::prelude::*;
use serde::{Deserialize, Serialize};

use crate::database::schema::{schema_snapshots, workspaces};

/// Workspace database model (Queryable)
#[derive(Debug, Clone, Queryable, Selectable, Serialize, Deserialize)]
#[diesel(table_name = workspaces)]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub database_type: String,
    pub connection_config: String,
    pub created_at: String,
    pub last_accessed: String,
    pub database_summary: Option<String>,
    pub llm_provider_id: Option<String>,
    pub llm_model_id: Option<String>,
}

/// New workspace for insertion (Insertable)
#[derive(Debug, Clone, Insertable)]
#[diesel(table_name = workspaces)]
pub struct NewWorkspace {
    pub id: String,
    pub name: String,
    pub database_type: String,
    pub connection_config: String,
    pub created_at: String,
    pub last_accessed: String,
    pub database_summary: Option<String>,
    pub llm_provider_id: Option<String>,
    pub llm_model_id: Option<String>,
}

/// Schema snapshot database model (Queryable)
#[derive(Debug, Clone, Queryable, Selectable, Serialize, Deserialize)]
#[diesel(table_name = schema_snapshots)]
pub struct SchemaSnapshotRecord {
    pub id: String,
    pub workspace_id: String,
    pub fingerprint: String,
    pub snapshot_data: String,
    pub created_at: String,
}

/// New schema snapshot for insertion (Insertable)
#[derive(Debug, Clone, Insertable)]
#[diesel(table_name = schema_snapshots)]
pub struct NewSchemaSnapshotRecord {
    pub id: String,
    pub workspace_id: String,
    pub fingerprint: String,
    pub snapshot_data: String,
    pub created_at: String,
}
