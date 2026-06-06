//! Collection Interpretation Agent
//!
//! This module provides the `CollectionInterpretationAgent` which uses LLM providers
//! to generate explanations for MongoDB/document database collections.

use chrono::Utc;
use std::sync::Arc;
use uuid::Uuid;

use crate::ai::extract_confidence_from_llm_response;
use crate::ai::prompts::collection::CollectionExplanationPrompt;
use crate::ai::prompts::PromptTemplate;
use crate::ai::provider::LLMProvider;
use crate::ai::types::CompletionRequest;
use crate::ai::verbosity::Verbosity;
use crate::database::error::DbError;
use crate::database::metadata::{
    CollectionMetadata, DocumentRelationshipMetadata, FieldMetadata, SchemaInference,
};
use crate::services::knowledge_store::{EntityType, ExplanationData, KnowledgeStore};

use super::schema_agent::{InterpretationResult, SchemaInterpretationConfig};

/// Agent for interpreting MongoDB collection structures
///
/// The Collection Interpretation Agent analyzes document collections
/// using LLM providers to generate human-readable explanations of:
/// - What collections represent
/// - Field purposes and semantics
/// - Document relationships and patterns
///
/// # Caching
///
/// The agent caches explanations using schema fingerprints for invalidation.
/// When the schema changes (fingerprint changes), cached explanations are
/// automatically invalidated.
pub struct CollectionInterpretationAgent {
    provider: Arc<dyn LLMProvider>,
    knowledge_store: Option<Arc<KnowledgeStore>>,
    config: SchemaInterpretationConfig,
    verbosity: Verbosity,
}

impl CollectionInterpretationAgent {
    /// Create a new collection interpretation agent
    pub fn new(provider: Arc<dyn LLMProvider>) -> Self {
        Self {
            provider,
            knowledge_store: None,
            config: SchemaInterpretationConfig::default(),
            verbosity: Verbosity::default(),
        }
    }

    /// Create a new agent with knowledge store for caching
    pub fn with_knowledge_store(
        provider: Arc<dyn LLMProvider>,
        knowledge_store: Arc<KnowledgeStore>,
    ) -> Self {
        Self {
            provider,
            knowledge_store: Some(knowledge_store),
            config: SchemaInterpretationConfig::default(),
            verbosity: Verbosity::default(),
        }
    }

    /// Set the verbosity level for explanations
    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    /// Explain what a MongoDB collection represents
    ///
    /// This method:
    /// 1. Checks the cache for existing explanations (if caching enabled)
    /// 2. If not cached, generates a new explanation using the LLM
    /// 3. Extracts confidence from the LLM response
    /// 4. Caches the result for future use
    ///
    /// # Arguments
    ///
    /// * `collection` - Collection metadata
    /// * `fields` - Field metadata from schema inference
    /// * `schema_inference` - Schema inference results
    /// * `relationships` - Detected document relationships
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    ///
    /// # Returns
    ///
    /// An `InterpretationResult` containing the explanation and metadata
    pub async fn explain_collection(
        &self,
        collection: CollectionMetadata,
        fields: Vec<FieldMetadata>,
        schema_inference: SchemaInference,
        relationships: Vec<DocumentRelationshipMetadata>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<InterpretationResult, DbError> {
        let entity_id = format!("collection:{}", collection.name);

        // Stage 1: Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) = store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    return Ok(InterpretationResult {
                        explanation: cached.explanation,
                        evidence: cached.evidence.unwrap_or_default(),
                        confidence: cached.confidence.unwrap_or(0.5),
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                    });
                }
            }
        }

        // Stage 2: Generate new explanation
        let collection_name = collection.name.clone();
        let prompt = CollectionExplanationPrompt::new(
            collection,
            fields.clone(),
            schema_inference,
            relationships,
        )
        .with_verbosity(self.verbosity);

        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        // Stage 3: Extract confidence and evidence
        let confidence = extract_confidence_from_llm_response(&response.content);
        let evidence = Self::extract_evidence(&collection_name, &fields);

        // Stage 4: Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Collection,
                    entity_id: entity_id.clone(),
                    explanation: response.content.clone(),
                    evidence: Some(evidence.clone()),
                    confidence: Some(confidence),
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        Ok(InterpretationResult {
            explanation: response.content,
            evidence,
            confidence,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
        })
    }

    /// Extract evidence citations from collection fields
    fn extract_evidence(collection_name: &str, fields: &[FieldMetadata]) -> Vec<String> {
        let mut evidence = vec![format!("collection:{}", collection_name)];

        // Add key fields as evidence
        for field in fields.iter().take(5) {
            if field.name == "_id" || field.is_indexed || field.is_reference {
                evidence.push(format!("field:{}.{}", collection_name, field.name));
            }
        }

        evidence
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::provider::StreamResponse;
    use crate::ai::types::CompletionResponse;
    use crate::database::metadata::CollectionType;
    use async_trait::async_trait;

    struct MockProvider {
        response: String,
    }

    #[async_trait]
    impl LLMProvider for MockProvider {
        async fn complete(&self, _request: CompletionRequest) -> Result<CompletionResponse, DbError> {
            Ok(CompletionResponse {
                content: self.response.clone(),
                model: "test".to_string(),
                usage: None,
                finish_reason: Some("stop".to_string()),
            })
        }

        async fn stream(&self, _request: CompletionRequest) -> Result<StreamResponse, DbError> {
            Err(DbError::Unsupported("streaming".to_string()))
        }

        fn context_limit(&self) -> usize {
            4096
        }

        fn supports_tools(&self) -> bool {
            false
        }

        fn provider_name(&self) -> &str {
            "mock"
        }
    }

    fn create_test_collection() -> CollectionMetadata {
        CollectionMetadata {
            name: "users".to_string(),
            database: "testdb".to_string(),
            collection_type: CollectionType::Collection,
            estimated_document_count: Some(1000),
            size_bytes: Some(1024000),
            avg_document_size: Some(1024),
            is_capped: false,
            capped_max_size: None,
            capped_max_documents: None,
            validation_rules: None,
            comment: None,
        }
    }

    fn create_test_schema_inference() -> SchemaInference {
        SchemaInference {
            documents_sampled: 100,
            confidence_score: 0.95,
            is_consistent: true,
            document_types: vec![],
        }
    }

    #[tokio::test]
    async fn test_explain_collection() {
        let provider = Arc::new(MockProvider {
            response: "**Confidence**: High\nThis collection stores user data.".to_string(),
        });

        let agent = CollectionInterpretationAgent::new(provider);

        let result = agent
            .explain_collection(
                create_test_collection(),
                vec![],
                create_test_schema_inference(),
                vec![],
                "test-workspace",
                "fingerprint-123",
            )
            .await;

        assert!(result.is_ok());
        let result = result.unwrap();
        assert!(!result.from_cache);
        assert!(result.explanation.contains("user"));
    }
}
