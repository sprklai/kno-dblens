use chrono::Utc;
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::database::DbPool;
use crate::database::error::DbError;
use crate::database::models::knowledge::{NewExplanation, NewUserAnnotation, UserAnnotation};
use crate::database::schema::{explanations, user_annotations};

/// Entity type for explanations
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum EntityType {
    Table,
    Column,
    Relationship,
    Query,
    Collection,
}

impl EntityType {
    pub fn as_str(&self) -> &str {
        match self {
            EntityType::Table => "table",
            EntityType::Column => "column",
            EntityType::Relationship => "relationship",
            EntityType::Query => "query",
            EntityType::Collection => "collection",
        }
    }

    pub fn from_str(s: &str) -> Result<Self, String> {
        match s {
            "table" => Ok(EntityType::Table),
            "column" => Ok(EntityType::Column),
            "relationship" => Ok(EntityType::Relationship),
            "query" => Ok(EntityType::Query),
            "collection" => Ok(EntityType::Collection),
            _ => Err(format!("Invalid entity type: {}", s)),
        }
    }
}

/// Explanation domain model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExplanationData {
    pub id: String,
    pub entity_type: EntityType,
    pub entity_id: String,
    pub explanation: String,
    pub evidence: Option<Vec<String>>,
    pub confidence: Option<f32>,
    pub fingerprint: String,
    pub created_at: String,
}

/// Annotation domain model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnnotationData {
    pub id: String,
    pub entity_id: String,
    pub annotation: String,
    pub created_at: String,
}

/// Knowledge store service
pub struct KnowledgeStore {
    db_pool: DbPool,
}

impl KnowledgeStore {
    /// Create a new knowledge store
    pub fn new(db_pool: DbPool) -> Self {
        Self { db_pool }
    }

    /// Save an explanation
    pub fn save_explanation(
        &self,
        workspace_id: &str,
        explanation: ExplanationData,
    ) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        let evidence_json = explanation
            .evidence
            .as_ref()
            .map(|e| serde_json::to_string(e))
            .transpose()
            .map_err(|e| DbError::Serialization(format!("Failed to serialize evidence: {}", e)))?;

        let new_explanation = NewExplanation {
            id: explanation.id,
            workspace_id: workspace_id.to_string(),
            entity_type: explanation.entity_type.as_str().to_string(),
            entity_id: explanation.entity_id,
            explanation: explanation.explanation,
            evidence: evidence_json,
            confidence: explanation.confidence,
            fingerprint: explanation.fingerprint,
            created_at: explanation.created_at,
        };

        diesel::insert_into(explanations::table)
            .values(&new_explanation)
            .execute(&mut conn)?;

        Ok(())
    }

    /// Get an explanation by entity ID and fingerprint
    /// Returns None if not found or fingerprint doesn't match (cache miss)
    pub fn get_explanation(
        &self,
        workspace_id: &str,
        entity_id: &str,
        fingerprint: &str,
    ) -> Result<Option<ExplanationData>, DbError> {
        let mut conn = self.db_pool.get()?;

        let record: Option<crate::database::models::knowledge::Explanation> = explanations::table
            .filter(explanations::workspace_id.eq(workspace_id))
            .filter(explanations::entity_id.eq(entity_id))
            .filter(explanations::fingerprint.eq(fingerprint))
            .order(explanations::created_at.desc())
            .first(&mut conn)
            .optional()?;

        match record {
            Some(record) => {
                let entity_type = EntityType::from_str(&record.entity_type)
                    .map_err(|e| DbError::Serialization(e))?;

                let evidence = record
                    .evidence
                    .as_ref()
                    .map(|e| serde_json::from_str(e))
                    .transpose()
                    .map_err(|e| {
                        DbError::Serialization(format!("Failed to deserialize evidence: {}", e))
                    })?;

                Ok(Some(ExplanationData {
                    id: record.id,
                    entity_type,
                    entity_id: record.entity_id,
                    explanation: record.explanation,
                    evidence,
                    confidence: record.confidence,
                    fingerprint: record.fingerprint,
                    created_at: record.created_at,
                }))
            }
            None => Ok(None),
        }
    }

    /// Get the most recent explanation for an entity, regardless of fingerprint
    /// This is used for offline mode when database connection is unavailable
    pub fn get_latest_explanation(
        &self,
        workspace_id: &str,
        entity_id: &str,
    ) -> Result<Option<ExplanationData>, DbError> {
        let mut conn = self.db_pool.get()?;

        let record: Option<crate::database::models::knowledge::Explanation> = explanations::table
            .filter(explanations::workspace_id.eq(workspace_id))
            .filter(explanations::entity_id.eq(entity_id))
            .order(explanations::created_at.desc())
            .first(&mut conn)
            .optional()?;

        match record {
            Some(record) => {
                let entity_type = EntityType::from_str(&record.entity_type)
                    .map_err(|e| DbError::Serialization(e))?;

                let evidence = record
                    .evidence
                    .as_ref()
                    .map(|e| serde_json::from_str(e))
                    .transpose()
                    .map_err(|e| {
                        DbError::Serialization(format!("Failed to deserialize evidence: {}", e))
                    })?;

                Ok(Some(ExplanationData {
                    id: record.id,
                    entity_type,
                    entity_id: record.entity_id,
                    explanation: record.explanation,
                    evidence,
                    confidence: record.confidence,
                    fingerprint: record.fingerprint,
                    created_at: record.created_at,
                }))
            }
            None => Ok(None),
        }
    }

    /// Invalidate all explanations with a specific fingerprint
    /// Returns the number of explanations invalidated
    pub fn invalidate_by_fingerprint(
        &self,
        workspace_id: &str,
        old_fingerprint: &str,
    ) -> Result<usize, DbError> {
        let mut conn = self.db_pool.get()?;

        let count = diesel::delete(
            explanations::table
                .filter(explanations::workspace_id.eq(workspace_id))
                .filter(explanations::fingerprint.eq(old_fingerprint)),
        )
        .execute(&mut conn)?;

        Ok(count)
    }

    /// Save a user annotation
    pub fn save_annotation(
        &self,
        workspace_id: &str,
        entity_id: &str,
        annotation: String,
    ) -> Result<AnnotationData, DbError> {
        let mut conn = self.db_pool.get()?;
        let now = Utc::now().to_rfc3339();
        let id = Uuid::new_v4().to_string();

        let new_annotation = NewUserAnnotation {
            id: id.clone(),
            workspace_id: workspace_id.to_string(),
            entity_id: entity_id.to_string(),
            annotation: annotation.clone(),
            created_at: now.clone(),
        };

        diesel::insert_into(user_annotations::table)
            .values(&new_annotation)
            .execute(&mut conn)?;

        Ok(AnnotationData {
            id,
            entity_id: entity_id.to_string(),
            annotation,
            created_at: now,
        })
    }

    /// Get all annotations for an entity
    pub fn get_annotations(
        &self,
        workspace_id: &str,
        entity_id: &str,
    ) -> Result<Vec<AnnotationData>, DbError> {
        let mut conn = self.db_pool.get()?;

        let records: Vec<UserAnnotation> = user_annotations::table
            .filter(user_annotations::workspace_id.eq(workspace_id))
            .filter(user_annotations::entity_id.eq(entity_id))
            .order(user_annotations::created_at.desc())
            .load(&mut conn)?;

        Ok(records
            .into_iter()
            .map(|record| AnnotationData {
                id: record.id,
                entity_id: record.entity_id,
                annotation: record.annotation,
                created_at: record.created_at,
            })
            .collect())
    }

    /// Delete an annotation by ID
    pub fn delete_annotation(&self, annotation_id: &str) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        diesel::delete(user_annotations::table.find(annotation_id)).execute(&mut conn)?;

        Ok(())
    }

    /// Clear all cached explanations for a workspace
    /// Returns the number of explanations cleared
    pub fn clear_workspace_cache(&self, workspace_id: &str) -> Result<usize, DbError> {
        let mut conn = self.db_pool.get()?;

        let count =
            diesel::delete(explanations::table.filter(explanations::workspace_id.eq(workspace_id)))
                .execute(&mut conn)?;

        Ok(count)
    }

    /// Count explanations by entity type for a workspace
    pub fn count_explanations(
        &self,
        workspace_id: &str,
        entity_type: EntityType,
    ) -> Result<usize, DbError> {
        let mut conn = self.db_pool.get()?;

        let count = explanations::table
            .filter(explanations::workspace_id.eq(workspace_id))
            .filter(explanations::entity_type.eq(entity_type.as_str()))
            .count()
            .get_result::<i64>(&mut conn)?;

        Ok(count as usize)
    }

    /// Count all annotations for a workspace
    pub fn count_annotations(&self, workspace_id: &str) -> Result<usize, DbError> {
        let mut conn = self.db_pool.get()?;

        let count = user_annotations::table
            .filter(user_annotations::workspace_id.eq(workspace_id))
            .count()
            .get_result::<i64>(&mut conn)?;

        Ok(count as usize)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use diesel_migrations::MigrationHarness;

    fn setup_test_pool() -> DbPool {
        use diesel::r2d2::{self, ConnectionManager};
        use diesel::sqlite::SqliteConnection;

        let manager = ConnectionManager::<SqliteConnection>::new(":memory:");
        let pool = r2d2::Pool::builder()
            .max_size(1)
            .build(manager)
            .expect("Failed to create pool");

        // Run migrations
        let mut conn = pool.get().expect("Failed to get connection");
        conn.run_pending_migrations(crate::database::MIGRATIONS)
            .expect("Failed to run migrations");

        pool
    }

    fn create_test_workspace(pool: &DbPool) -> String {
        use crate::database::config::{ConnectionConfig, SQLiteConfig};
        use crate::services::workspace::WorkspaceManager;
        use std::path::PathBuf;

        let manager = WorkspaceManager::new(pool.clone());
        let config = ConnectionConfig::SQLite(SQLiteConfig {
            path: PathBuf::from("/tmp/test.db"),
            read_only: false,
        });

        manager
            .create_workspace("Test Workspace".to_string(), config)
            .expect("Failed to create workspace")
            .id
    }

    #[test]
    fn test_save_and_get_explanation() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let store = KnowledgeStore::new(pool);

        let explanation = ExplanationData {
            id: Uuid::new_v4().to_string(),
            entity_type: EntityType::Table,
            entity_id: "users".to_string(),
            explanation: "This table stores user accounts".to_string(),
            evidence: Some(vec!["column:id".to_string(), "column:email".to_string()]),
            confidence: Some(0.95),
            fingerprint: "abc123".to_string(),
            created_at: Utc::now().to_rfc3339(),
        };

        store
            .save_explanation(&workspace_id, explanation.clone())
            .expect("Failed to save explanation");

        let retrieved = store
            .get_explanation(&workspace_id, "users", "abc123")
            .expect("Failed to get explanation")
            .expect("Explanation not found");

        assert_eq!(retrieved.entity_id, "users");
        assert_eq!(retrieved.explanation, "This table stores user accounts");
        assert_eq!(retrieved.confidence, Some(0.95));
    }

    #[test]
    fn test_fingerprint_mismatch() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let store = KnowledgeStore::new(pool);

        let explanation = ExplanationData {
            id: Uuid::new_v4().to_string(),
            entity_type: EntityType::Table,
            entity_id: "users".to_string(),
            explanation: "This table stores user accounts".to_string(),
            evidence: None,
            confidence: Some(0.95),
            fingerprint: "abc123".to_string(),
            created_at: Utc::now().to_rfc3339(),
        };

        store
            .save_explanation(&workspace_id, explanation)
            .expect("Failed to save explanation");

        // Try to get with different fingerprint (cache miss)
        let retrieved = store
            .get_explanation(&workspace_id, "users", "xyz789")
            .expect("Failed to query explanation");

        assert!(retrieved.is_none());
    }

    #[test]
    fn test_invalidate_by_fingerprint() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let store = KnowledgeStore::new(pool);

        let explanation = ExplanationData {
            id: Uuid::new_v4().to_string(),
            entity_type: EntityType::Table,
            entity_id: "users".to_string(),
            explanation: "This table stores user accounts".to_string(),
            evidence: None,
            confidence: Some(0.95),
            fingerprint: "abc123".to_string(),
            created_at: Utc::now().to_rfc3339(),
        };

        store
            .save_explanation(&workspace_id, explanation)
            .expect("Failed to save explanation");

        let count = store
            .invalidate_by_fingerprint(&workspace_id, "abc123")
            .expect("Failed to invalidate");

        assert_eq!(count, 1);

        let retrieved = store
            .get_explanation(&workspace_id, "users", "abc123")
            .expect("Failed to query explanation");

        assert!(retrieved.is_none());
    }

    #[test]
    fn test_save_and_get_annotations() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let store = KnowledgeStore::new(pool);

        let annotation1 = store
            .save_annotation(
                &workspace_id,
                "users",
                "This is the main user table".to_string(),
            )
            .expect("Failed to save annotation");

        let annotation2 = store
            .save_annotation(&workspace_id, "users", "Updated weekly".to_string())
            .expect("Failed to save annotation");

        let annotations = store
            .get_annotations(&workspace_id, "users")
            .expect("Failed to get annotations");

        assert_eq!(annotations.len(), 2);
        assert!(annotations.iter().any(|a| a.id == annotation1.id));
        assert!(annotations.iter().any(|a| a.id == annotation2.id));
    }

    #[test]
    fn test_clear_workspace_cache() {
        let pool = setup_test_pool();
        let workspace_id = create_test_workspace(&pool);
        let store = KnowledgeStore::new(pool);

        let explanation1 = ExplanationData {
            id: Uuid::new_v4().to_string(),
            entity_type: EntityType::Table,
            entity_id: "users".to_string(),
            explanation: "Users table".to_string(),
            evidence: None,
            confidence: Some(0.95),
            fingerprint: "abc123".to_string(),
            created_at: Utc::now().to_rfc3339(),
        };

        let explanation2 = ExplanationData {
            id: Uuid::new_v4().to_string(),
            entity_type: EntityType::Table,
            entity_id: "posts".to_string(),
            explanation: "Posts table".to_string(),
            evidence: None,
            confidence: Some(0.90),
            fingerprint: "abc123".to_string(),
            created_at: Utc::now().to_rfc3339(),
        };

        store
            .save_explanation(&workspace_id, explanation1)
            .expect("Failed to save explanation 1");
        store
            .save_explanation(&workspace_id, explanation2)
            .expect("Failed to save explanation 2");

        let count = store
            .clear_workspace_cache(&workspace_id)
            .expect("Failed to clear cache");

        assert_eq!(count, 2);
    }
}
