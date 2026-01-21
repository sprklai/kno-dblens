use diesel::prelude::*;
use serde::{Deserialize, Serialize};

use crate::database::schema::{explanations, user_annotations};

/// Explanation database model (Queryable)
#[derive(Debug, Clone, Queryable, Selectable, Serialize, Deserialize)]
#[diesel(table_name = explanations)]
pub struct Explanation {
    pub id: String,
    pub workspace_id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub explanation: String,
    pub evidence: Option<String>,
    pub confidence: Option<f32>,
    pub fingerprint: String,
    pub created_at: String,
}

/// New explanation for insertion (Insertable)
#[derive(Debug, Clone, Insertable)]
#[diesel(table_name = explanations)]
pub struct NewExplanation {
    pub id: String,
    pub workspace_id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub explanation: String,
    pub evidence: Option<String>,
    pub confidence: Option<f32>,
    pub fingerprint: String,
    pub created_at: String,
}

/// User annotation database model (Queryable)
#[derive(Debug, Clone, Queryable, Selectable, Serialize, Deserialize)]
#[diesel(table_name = user_annotations)]
pub struct UserAnnotation {
    pub id: String,
    pub workspace_id: String,
    pub entity_id: String,
    pub annotation: String,
    pub created_at: String,
}

/// New user annotation for insertion (Insertable)
#[derive(Debug, Clone, Insertable)]
#[diesel(table_name = user_annotations)]
pub struct NewUserAnnotation {
    pub id: String,
    pub workspace_id: String,
    pub entity_id: String,
    pub annotation: String,
    pub created_at: String,
}
