//! Relationship Inference Agent
//!
//! This module provides the `RelationshipInferenceAgent` which uses LLM providers
//! to explain database relationships and infer implicit relationships from naming patterns.

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::ai::prompts::PromptTemplate;
use crate::ai::prompts::relationship::{
    ExplainRelationshipNetworkPrompt, ExplainRelationshipPrompt, InferImplicitRelationshipsPrompt,
};
use crate::ai::provider::LLMProvider;
use crate::ai::types::CompletionRequest;
use crate::ai::verbosity::Verbosity;
use crate::database::error::DbError;
use crate::database::metadata::{RelationshipMetadata, RelationshipType};
use crate::services::knowledge_store::{EntityType, ExplanationData, KnowledgeStore};
use crate::services::schema_snapshot::EnrichedTableMetadata;

/// Configuration for relationship inference
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelationshipInferenceConfig {
    /// Model to use for completions
    pub model: String,
    /// Temperature for LLM completions (0.0 - 1.0)
    pub temperature: f32,
    /// Maximum tokens for completions
    pub max_tokens: u32,
    /// Whether to cache explanations
    pub enable_caching: bool,
    /// Minimum confidence threshold for implicit relationships (0.0 - 1.0)
    pub min_confidence_threshold: f32,
}

impl Default for RelationshipInferenceConfig {
    fn default() -> Self {
        Self {
            model: "anthropic/claude-sonnet-4.5".to_string(),
            temperature: 0.3, // Lower temperature for deterministic inference
            max_tokens: 1500,
            enable_caching: true,
            min_confidence_threshold: 0.6, // Medium confidence or higher
        }
    }
}

impl RelationshipInferenceConfig {
    /// Create a new config with the specified model
    pub fn with_model(model: impl Into<String>) -> Self {
        Self {
            model: model.into(),
            ..Default::default()
        }
    }
}

/// Result of a relationship interpretation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelationshipInterpretation {
    /// The explanation text
    pub explanation: String,
    /// Evidence citations from the schema
    pub evidence: Vec<String>,
    /// Confidence score (0.0 - 1.0)
    pub confidence: f32,
    /// Whether this result came from cache
    pub from_cache: bool,
    /// The fingerprint used for caching
    pub fingerprint: Option<String>,
    /// Inferred cardinality (one-to-one, one-to-many, etc.)
    pub cardinality: Option<RelationshipType>,
    /// Lifecycle behavior (cascade, restrict, etc.)
    pub lifecycle: Option<String>,
}

/// Inferred implicit relationship
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImplicitRelationship {
    /// Column name that appears to be a foreign key
    pub column_name: String,
    /// Likely target table
    pub target_table: String,
    /// Confidence in this inference (0.0 - 1.0)
    pub confidence: f32,
    /// Reasoning for the inference
    pub reason: String,
}

/// Agent for inferring and explaining database relationships
///
/// The Relationship Inference Agent analyzes database relationships using LLM providers
/// to generate explanations about:
/// - What relationships represent in business terms
/// - Cardinality (one-to-one, one-to-many, many-to-many)
/// - Lifecycle behavior (cascade, restrict)
/// - Implicit relationships based on naming patterns
///
/// # Features
///
/// - **Explicit Relationship Explanation**: Explains foreign key relationships
/// - **Implicit Relationship Inference**: Detects likely relationships from naming patterns
/// - **Network Analysis**: Explains how tables relate to each other in the schema
/// - **Confidence Scoring**: Provides confidence scores for inferred relationships
///
/// # Caching
///
/// The agent caches explanations using schema fingerprints for invalidation.
/// When the schema changes (fingerprint changes), cached explanations are
/// automatically invalidated.
pub struct RelationshipInferenceAgent {
    provider: Arc<dyn LLMProvider>,
    knowledge_store: Option<Arc<KnowledgeStore>>,
    config: RelationshipInferenceConfig,
    verbosity: Verbosity,
}

impl RelationshipInferenceAgent {
    /// Create a new relationship inference agent
    pub fn new(provider: Arc<dyn LLMProvider>) -> Self {
        Self {
            provider,
            knowledge_store: None,
            config: RelationshipInferenceConfig::default(),
            verbosity: Verbosity::default(),
        }
    }

    /// Create a new agent with knowledge store for caching
    pub fn with_knowledge_store(provider: Arc<dyn LLMProvider>, knowledge_store: Arc<KnowledgeStore>) -> Self {
        Self {
            provider,
            knowledge_store: Some(knowledge_store),
            config: RelationshipInferenceConfig::default(),
            verbosity: Verbosity::default(),
        }
    }

    /// Create a new agent with custom configuration
    pub fn with_config(mut self, config: RelationshipInferenceConfig) -> Self {
        self.config = config;
        self
    }

    /// Set the verbosity level for explanations
    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    /// Explain a database relationship
    ///
    /// This method:
    /// 1. Checks the cache for existing explanations
    /// 2. If not cached, generates a new explanation using the LLM
    /// 3. Extracts cardinality, lifecycle, and confidence information
    /// 4. Caches the result for future use
    ///
    /// # Arguments
    ///
    /// * `from_table` - Source table name
    /// * `to_table` - Target table name
    /// * `relationship` - Relationship metadata
    /// * `from_table_info` - Optional enriched metadata for source table
    /// * `to_table_info` - Optional enriched metadata for target table
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn explain_relationship(
        &self,
        from_table: String,
        to_table: String,
        relationship: RelationshipMetadata,
        from_table_info: Option<EnrichedTableMetadata>,
        to_table_info: Option<EnrichedTableMetadata>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<RelationshipInterpretation, DbError> {
        let entity_id = format!("relationship:{}:{}", from_table, to_table);

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    let confidence = cached.confidence.unwrap_or(0.5);
                    let cardinality = Self::extract_cardinality(&cached.explanation);
                    let lifecycle = Self::extract_lifecycle(&cached.explanation);

                    return Ok(RelationshipInterpretation {
                        explanation: cached.explanation,
                        evidence: cached.evidence.unwrap_or_default(),
                        confidence,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        cardinality,
                        lifecycle,
                    });
                }
            }
        }

        // Generate new explanation
        let prompt = ExplainRelationshipPrompt::new(
            from_table.clone(),
            to_table.clone(),
            relationship.clone(),
            from_table_info,
            to_table_info,
        )
        .with_verbosity(self.verbosity);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        // Extract metadata from response
        let confidence = Self::extract_confidence(&response.content);
        let cardinality = Self::extract_cardinality(&response.content);
        let lifecycle = Self::extract_lifecycle(&response.content);
        let evidence = vec![
            format!(
                "relationship:{}:{}:{}",
                from_table, relationship.from_column, to_table
            ),
            format!("table:{}", from_table),
            format!("table:{}", to_table),
        ];

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Relationship,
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

        Ok(RelationshipInterpretation {
            explanation: response.content,
            evidence,
            confidence,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            cardinality,
            lifecycle,
        })
    }

    /// Infer implicit relationships based on naming patterns
    ///
    /// This method analyzes column names to identify likely foreign key
    /// relationships that aren't explicitly defined in the schema.
    ///
    /// # Arguments
    ///
    /// * `table` - Table to analyze
    /// * `all_tables` - List of all table names in the database
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn infer_implicit_relationships(
        &self,
        table: EnrichedTableMetadata,
        all_tables: Vec<String>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<Vec<ImplicitRelationship>, DbError> {
        let table_name = table.metadata.name.clone();
        let entity_id = format!("implicit_relationships:{}", table_name);

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    let relationships = Self::parse_implicit_relationships(&cached.explanation);
                    return Ok(relationships
                        .into_iter()
                        .filter(|r| r.confidence >= self.config.min_confidence_threshold)
                        .collect());
                }
            }
        }

        // Generate new analysis
        let prompt = InferImplicitRelationshipsPrompt::new(table, all_tables);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Relationship,
                    entity_id: entity_id.clone(),
                    explanation: response.content.clone(),
                    evidence: Some(vec![format!("table:{}", table_name)]),
                    confidence: Some(0.7), // Default confidence for inference
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        // Parse the response
        let relationships = Self::parse_implicit_relationships(&response.content);

        // Filter by confidence threshold
        let filtered: Vec<ImplicitRelationship> = relationships
            .into_iter()
            .filter(|r| r.confidence >= self.config.min_confidence_threshold)
            .collect();

        Ok(filtered)
    }

    /// Explain how a table relates to others in the database
    ///
    /// This method analyzes the network of relationships around a central table.
    ///
    /// # Arguments
    ///
    /// * `central_table` - The table to analyze
    /// * `related_tables` - List of (table_name, relationship_type, via_column)
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn explain_relationship_network(
        &self,
        central_table: String,
        related_tables: Vec<(String, RelationshipType, String)>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<RelationshipInterpretation, DbError> {
        let entity_id = format!("network:{}", central_table);

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    let confidence = cached.confidence.unwrap_or(0.5);
                    return Ok(RelationshipInterpretation {
                        explanation: cached.explanation,
                        evidence: cached.evidence.unwrap_or_default(),
                        confidence,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        cardinality: None,
                        lifecycle: None,
                    });
                }
            }
        }

        // Build evidence list
        let mut evidence = vec![format!("table:{}", central_table)];
        for (table, _, _) in &related_tables {
            evidence.push(format!("table:{}", table));
        }

        // Generate new analysis
        let prompt = ExplainRelationshipNetworkPrompt::new(central_table.clone(), related_tables);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        let confidence = Self::extract_confidence(&response.content);

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Relationship,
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

        Ok(RelationshipInterpretation {
            explanation: response.content,
            evidence,
            confidence,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            cardinality: None,
            lifecycle: None,
        })
    }

    /// Extract confidence score from LLM response
    fn extract_confidence(content: &str) -> f32 {
        let content_lower = content.to_lowercase();

        if content_lower.contains("confidence: high")
            || content_lower.contains("confidence**: high")
            || content_lower.contains("high confidence")
            || content_lower.contains("confidence:** high")
        {
            return 0.9;
        }

        if content_lower.contains("confidence: medium")
            || content_lower.contains("confidence**: medium")
            || content_lower.contains("medium confidence")
            || content_lower.contains("confidence:** medium")
        {
            return 0.6;
        }

        if content_lower.contains("confidence: low")
            || content_lower.contains("confidence**: low")
            || content_lower.contains("low confidence")
            || content_lower.contains("confidence:** low")
        {
            return 0.3;
        }

        0.5
    }

    /// Extract cardinality from LLM response
    fn extract_cardinality(content: &str) -> Option<RelationshipType> {
        let content_lower = content.to_lowercase();

        if content_lower.contains("one-to-one") || content_lower.contains("one to one") {
            Some(RelationshipType::OneToOne)
        } else if content_lower.contains("one-to-many") || content_lower.contains("one to many") {
            Some(RelationshipType::OneToMany)
        } else if content_lower.contains("many-to-one") || content_lower.contains("many to one") {
            Some(RelationshipType::ManyToOne)
        } else if content_lower.contains("many-to-many") || content_lower.contains("many to many") {
            Some(RelationshipType::ManyToMany)
        } else {
            None
        }
    }

    /// Extract lifecycle behavior from LLM response
    fn extract_lifecycle(content: &str) -> Option<String> {
        let content_lower = content.to_lowercase();

        if content_lower.contains("cascade") {
            Some("CASCADE".to_string())
        } else if content_lower.contains("restrict") {
            Some("RESTRICT".to_string())
        } else if content_lower.contains("set null") {
            Some("SET NULL".to_string())
        } else if content_lower.contains("no action") {
            Some("NO ACTION".to_string())
        } else {
            None
        }
    }

    /// Parse implicit relationships from LLM response
    ///
    /// Expected format:
    /// - `column_name` -> `table_name` (confidence: High/Medium/Low, reason: ...)
    fn parse_implicit_relationships(content: &str) -> Vec<ImplicitRelationship> {
        let mut relationships = Vec::new();

        for line in content.lines() {
            let line = line.trim();
            if !line.starts_with('-') && !line.starts_with('*') {
                continue;
            }

            // Parse format: - `column_name` -> `table_name` (confidence: X, reason: Y)
            // Also handle unicode arrow
            let arrow_pos = line.find("->").or_else(|| line.find('→'));
            if let Some(pos) = arrow_pos {
                let arrow_len = if line[pos..].starts_with("->") { 2 } else { 3 }; // Unicode arrow is 3 bytes
                let before_arrow = &line[..pos];
                let after_arrow = &line[pos + arrow_len..];

                // Extract column name
                let column_name = before_arrow
                    .trim()
                    .trim_start_matches('-')
                    .trim_start_matches('*')
                    .trim()
                    .trim_matches('`')
                    .trim_matches('\'')
                    .to_string();

                if column_name.is_empty() {
                    continue;
                }

                // Extract table name and metadata
                let (table_name, metadata) = if let Some(paren_pos) = after_arrow.find('(') {
                    let table = after_arrow[..paren_pos]
                        .trim()
                        .trim_matches('`')
                        .trim_matches('\'')
                        .to_string();
                    let meta = &after_arrow[paren_pos..];
                    (table, meta.to_string())
                } else {
                    let table = after_arrow
                        .trim()
                        .trim_matches('`')
                        .trim_matches('\'')
                        .to_string();
                    (table, String::new())
                };

                if table_name.is_empty() {
                    continue;
                }

                // Extract confidence
                let confidence = if metadata.to_lowercase().contains("high") {
                    0.9
                } else if metadata.to_lowercase().contains("medium") {
                    0.6
                } else if metadata.to_lowercase().contains("low") {
                    0.3
                } else {
                    0.5
                };

                // Extract reason
                let reason = if let Some(reason_pos) = metadata.to_lowercase().find("reason:") {
                    metadata[reason_pos + 7..]
                        .trim()
                        .trim_end_matches(')')
                        .to_string()
                } else {
                    "Naming pattern match".to_string()
                };

                relationships.push(ImplicitRelationship {
                    column_name,
                    target_table: table_name,
                    confidence,
                    reason,
                });
            }
        }

        relationships
    }

    /// Clear cached explanations for a workspace
    pub fn clear_cache(&self, workspace_id: &str) -> Result<usize, DbError> {
        if let Some(ref store) = self.knowledge_store {
            store.clear_workspace_cache(workspace_id)
        } else {
            Ok(0)
        }
    }

    /// Invalidate cache based on fingerprint
    pub fn invalidate_cache(
        &self,
        workspace_id: &str,
        old_fingerprint: &str,
    ) -> Result<usize, DbError> {
        if let Some(ref store) = self.knowledge_store {
            store.invalidate_by_fingerprint(workspace_id, old_fingerprint)
        } else {
            Ok(0)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::provider::StreamResponse;
    use crate::ai::types::CompletionResponse;
    use crate::database::metadata::{ColumnMetadata, TableMetadata, TableType};
    use crate::services::schema_snapshot::{ColumnSemanticType, EnrichedColumnMetadata, TableRole};
    use async_trait::async_trait;
    use std::sync::Mutex;

    /// Mock LLM Provider for testing
    struct MockLLMProvider {
        responses: Mutex<Vec<String>>,
    }

    impl MockLLMProvider {
        fn new(responses: Vec<String>) -> Self {
            Self {
                responses: Mutex::new(responses),
            }
        }
    }

    #[async_trait]
    impl LLMProvider for MockLLMProvider {
        async fn complete(
            &self,
            _request: CompletionRequest,
        ) -> crate::ai::provider::Result<CompletionResponse> {
            let mut responses = self.responses.lock().unwrap();
            if responses.is_empty() {
                return Err(DbError::Provider("No more mock responses".to_string()));
            }
            let content = responses.remove(0);
            Ok(CompletionResponse {
                content,
                model: "mock".to_string(),
                usage: None,
                finish_reason: Some("stop".to_string()),
            })
        }

        async fn stream(
            &self,
            _request: CompletionRequest,
        ) -> crate::ai::provider::Result<StreamResponse> {
            Err(DbError::Unsupported(
                "Streaming not implemented for mock".to_string(),
            ))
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

    fn create_test_table(name: &str) -> EnrichedTableMetadata {
        EnrichedTableMetadata {
            metadata: TableMetadata {
                name: name.to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: None,
                row_count: Some(100),
            },
            role: TableRole::Transactional,
            columns: vec![
                EnrichedColumnMetadata {
                    metadata: ColumnMetadata {
                        name: "id".to_string(),
                        table_name: name.to_string(),
                        data_type: "INTEGER".to_string(),
                        is_nullable: false,
                        is_primary_key: true,
                        default_value: None,
                        comment: None,
                        ordinal_position: 1,
                    },
                    semantic_type: ColumnSemanticType::PrimaryKey,
                    is_foreign_key: false,
                    stats: None,
                },
                EnrichedColumnMetadata {
                    metadata: ColumnMetadata {
                        name: "user_id".to_string(),
                        table_name: name.to_string(),
                        data_type: "INTEGER".to_string(),
                        is_nullable: false,
                        is_primary_key: false,
                        default_value: None,
                        comment: None,
                        ordinal_position: 2,
                    },
                    semantic_type: ColumnSemanticType::ForeignKey,
                    is_foreign_key: true,
                    stats: None,
                },
            ],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        }
    }

    #[test]
    fn test_confidence_extraction() {
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_confidence(
                "**Confidence**: High - very certain"
            ),
            0.9
        );
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_confidence(
                "Confidence: Medium - somewhat certain"
            ),
            0.6
        );
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_confidence(
                "Low confidence due to ambiguity"
            ),
            0.3
        );
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_confidence(
                "No confidence mentioned"
            ),
            0.5
        );
    }

    #[test]
    fn test_cardinality_extraction() {
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_cardinality(
                "This is a one-to-many relationship"
            ),
            Some(RelationshipType::OneToMany)
        );
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_cardinality(
                "Many-to-one cardinality"
            ),
            Some(RelationshipType::ManyToOne)
        );
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_cardinality(
                "One to one relationship"
            ),
            Some(RelationshipType::OneToOne)
        );
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_cardinality("No cardinality"),
            None
        );
    }

    #[test]
    fn test_lifecycle_extraction() {
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_lifecycle(
                "Deleting would cascade"
            ),
            Some("CASCADE".to_string())
        );
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_lifecycle("Restrict deletion"),
            Some("RESTRICT".to_string())
        );
        assert_eq!(
            RelationshipInferenceAgent::<MockLLMProvider>::extract_lifecycle("No lifecycle info"),
            None
        );
    }

    #[test]
    fn test_parse_implicit_relationships() {
        let content = r#"Based on naming patterns:

- `user_id` -> `users` (confidence: High, reason: Column name matches table name pattern)
- `author_id` -> `users` (confidence: Medium, reason: Semantic meaning suggests user reference)
- `parent_id` -> `posts` (confidence: Low, reason: Self-referential pattern)"#;

        let relationships =
            RelationshipInferenceAgent::<MockLLMProvider>::parse_implicit_relationships(content);

        assert_eq!(relationships.len(), 3);
        assert_eq!(relationships[0].column_name, "user_id");
        assert_eq!(relationships[0].target_table, "users");
        assert_eq!(relationships[0].confidence, 0.9);

        assert_eq!(relationships[1].column_name, "author_id");
        assert_eq!(relationships[1].confidence, 0.6);

        assert_eq!(relationships[2].column_name, "parent_id");
        assert_eq!(relationships[2].confidence, 0.3);
    }

    #[tokio::test]
    async fn test_explain_relationship() {
        let mock_response = r#"**Business Meaning**: Posts belong to users, representing authorship.

**Cardinality**: This is a many-to-one relationship - many posts can belong to one user.

**Lifecycle**: Deleting a user would likely cascade to their posts.

**Confidence**: High - Based on standard foreign key pattern"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = RelationshipInferenceAgent::new(provider);

        let relationship = RelationshipMetadata {
            id: "rel1".to_string(),
            from_table: "posts".to_string(),
            from_column: "user_id".to_string(),
            to_table: "users".to_string(),
            to_column: "id".to_string(),
            is_explicit: true,
            relationship_type: RelationshipType::ManyToOne,
            confidence: None,
        };

        let result = agent
            .explain_relationship(
                "posts".to_string(),
                "users".to_string(),
                relationship,
                None,
                None,
                "test_workspace",
                "fingerprint123",
            )
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert_eq!(result.cardinality, Some(RelationshipType::ManyToOne));
        assert_eq!(result.lifecycle, Some("CASCADE".to_string()));
        assert_eq!(result.confidence, 0.9);
    }

    #[tokio::test]
    async fn test_infer_implicit_relationships() {
        let mock_response = r#"Based on naming patterns:

- `user_id` -> `users` (confidence: High, reason: Column name matches table name pattern)
- `category_id` -> `categories` (confidence: Medium, reason: Standard FK naming)"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = RelationshipInferenceAgent::new(provider);

        let table = create_test_table("posts");
        let all_tables = vec![
            "users".to_string(),
            "posts".to_string(),
            "categories".to_string(),
        ];

        let result = agent
            .infer_implicit_relationships(table, all_tables, "test_workspace", "fingerprint123")
            .await
            .unwrap();

        assert_eq!(result.len(), 2);
        assert_eq!(result[0].column_name, "user_id");
        assert_eq!(result[0].target_table, "users");
        assert_eq!(result[0].confidence, 0.9);
    }

    #[tokio::test]
    async fn test_explain_relationship_network() {
        let mock_response = r#"The `users` table is a central entity in the database.
It has one-to-many relationships with both `posts` and `comments`.

**Confidence**: High - Clear network pattern"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = RelationshipInferenceAgent::new(provider);

        let related = vec![
            (
                "posts".to_string(),
                RelationshipType::OneToMany,
                "user_id".to_string(),
            ),
            (
                "comments".to_string(),
                RelationshipType::OneToMany,
                "user_id".to_string(),
            ),
        ];

        let result = agent
            .explain_relationship_network(
                "users".to_string(),
                related,
                "test_workspace",
                "fingerprint123",
            )
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert_eq!(result.confidence, 0.9);
        assert!(result.explanation.contains("central entity"));
    }

    #[test]
    fn test_config_default() {
        let config = RelationshipInferenceConfig::default();

        assert_eq!(config.model, "anthropic/claude-sonnet-4.5");
        assert_eq!(config.temperature, 0.3);
        assert_eq!(config.max_tokens, 1500);
        assert!(config.enable_caching);
        assert_eq!(config.min_confidence_threshold, 0.6);
    }
}
