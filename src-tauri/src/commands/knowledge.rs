use serde::{Deserialize, Serialize};
use tauri::State;

use crate::database::DbPool;
use crate::services::knowledge_store::{AnnotationData, EntityType, KnowledgeStore};

/// Annotation response
#[derive(Debug, Serialize, Deserialize)]
pub struct AnnotationResponse {
    pub id: String,
    pub entity_id: String,
    pub annotation: String,
    pub created_at: String,
}

impl From<AnnotationData> for AnnotationResponse {
    fn from(annotation: AnnotationData) -> Self {
        Self {
            id: annotation.id,
            entity_id: annotation.entity_id,
            annotation: annotation.annotation,
            created_at: annotation.created_at,
        }
    }
}

/// Save a user annotation for a schema entity
#[tauri::command]
pub fn save_annotation_command(
    workspace_id: String,
    entity_id: String,
    annotation: String,
    pool: State<'_, DbPool>,
) -> Result<AnnotationResponse, String> {
    let knowledge_store = KnowledgeStore::new(pool.inner().clone());

    // Save annotation (entity_type is not needed in the current API)
    let result = knowledge_store
        .save_annotation(&workspace_id, &entity_id, annotation)
        .map_err(|e| format!("Failed to save annotation: {}", e))?;

    Ok(AnnotationResponse::from(result))
}

/// Get all annotations for a schema entity
#[tauri::command]
pub fn get_annotations_command(
    workspace_id: String,
    entity_id: String,
    pool: State<'_, DbPool>,
) -> Result<Vec<AnnotationResponse>, String> {
    let knowledge_store = KnowledgeStore::new(pool.inner().clone());

    // Get annotations
    let annotations = knowledge_store
        .get_annotations(&workspace_id, &entity_id)
        .map_err(|e| format!("Failed to get annotations: {}", e))?;

    Ok(annotations
        .into_iter()
        .map(AnnotationResponse::from)
        .collect())
}

/// Clear all cached explanations for a workspace
#[tauri::command]
pub fn clear_cache_command(workspace_id: String, pool: State<'_, DbPool>) -> Result<usize, String> {
    let knowledge_store = KnowledgeStore::new(pool.inner().clone());

    // Clear cache
    let count = knowledge_store
        .clear_workspace_cache(&workspace_id)
        .map_err(|e| format!("Failed to clear cache: {}", e))?;

    Ok(count)
}

/// Get cache statistics for a workspace
#[tauri::command]
pub fn get_cache_stats_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
) -> Result<CacheStats, String> {
    let knowledge_store = KnowledgeStore::new(pool.inner().clone());

    // Get explanation count by entity type
    let table_count = knowledge_store
        .count_explanations(&workspace_id, EntityType::Table)
        .map_err(|e| format!("Failed to count table explanations: {}", e))?;

    let column_count = knowledge_store
        .count_explanations(&workspace_id, EntityType::Column)
        .map_err(|e| format!("Failed to count column explanations: {}", e))?;

    let relationship_count = knowledge_store
        .count_explanations(&workspace_id, EntityType::Relationship)
        .map_err(|e| format!("Failed to count relationship explanations: {}", e))?;

    let query_count = knowledge_store
        .count_explanations(&workspace_id, EntityType::Query)
        .map_err(|e| format!("Failed to count query explanations: {}", e))?;

    let annotation_count = knowledge_store
        .count_annotations(&workspace_id)
        .map_err(|e| format!("Failed to count annotations: {}", e))?;

    Ok(CacheStats {
        workspace_id,
        table_explanations: table_count,
        column_explanations: column_count,
        relationship_explanations: relationship_count,
        query_explanations: query_count,
        annotations: annotation_count,
        total_explanations: table_count + column_count + relationship_count + query_count,
    })
}

/// Cache statistics response
#[derive(Debug, Serialize, Deserialize)]
pub struct CacheStats {
    pub workspace_id: String,
    pub table_explanations: usize,
    pub column_explanations: usize,
    pub relationship_explanations: usize,
    pub query_explanations: usize,
    pub annotations: usize,
    pub total_explanations: usize,
}
