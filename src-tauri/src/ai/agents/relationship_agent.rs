use crate::ai::prompts::relationship::{
    ExplainRelationshipNetworkPrompt, ExplainRelationshipPrompt, InferImplicitRelationshipsPrompt,
};
use crate::ai::prompts::PromptTemplate;
use crate::ai::provider::LLMProvider;
use crate::ai::types::{CompletionRequest, CompletionResponse};
use crate::database::error::DbError;
use crate::database::metadata::{RelationshipMetadata, RelationshipType};
use crate::services::knowledge_store::KnowledgeStore;
use crate::services::schema_snapshot::EnrichedTableMetadata;
use std::sync::Arc;

/// Configuration for relationship inference
#[derive(Debug, Clone)]
pub struct RelationshipInferenceConfig {
    /// Temperature for LLM completions (0.0 - 1.0)
    pub temperature: f32,
    /// Maximum tokens for completions
    pub max_tokens: usize,
    /// Whether to cache explanations
    pub enable_caching: bool,
    /// Minimum confidence threshold for implicit relationships (0.0 - 1.0)
    pub min_confidence_threshold: f32,
}

impl Default for RelationshipInferenceConfig {
    fn default() -> Self {
        Self {
            temperature: 0.3, // Lower temperature for deterministic inference
            max_tokens: 1500,
            enable_caching: true,
            min_confidence_threshold: 0.6, // Medium confidence or higher
        }
    }
}

/// Result of a relationship inference
#[derive(Debug, Clone)]
pub struct RelationshipInterpretation {
    /// The explanation text
    pub explanation: String,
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
#[derive(Debug, Clone)]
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
pub struct RelationshipInferenceAgent {
    provider: Arc<dyn LLMProvider>,
    knowledge_store: Arc<KnowledgeStore>,
    config: RelationshipInferenceConfig,
}

impl RelationshipInferenceAgent {
    /// Create a new relationship inference agent
    pub fn new(
        provider: Arc<dyn LLMProvider>,
        knowledge_store: Arc<KnowledgeStore>,
    ) -> Self {
        Self {
            provider,
            knowledge_store,
            config: RelationshipInferenceConfig::default(),
        }
    }

    /// Create a new agent with custom configuration
    pub fn with_config(
        provider: Arc<dyn LLMProvider>,
        knowledge_store: Arc<KnowledgeStore>,
        config: RelationshipInferenceConfig,
    ) -> Self {
        Self {
            provider,
            knowledge_store,
            config,
        }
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
            if let Some(cached) = self
                .knowledge_store
                .get_explanation(workspace_id, &entity_id, fingerprint)?
            {
                let confidence = self.extract_confidence(&cached.content);
                let cardinality = self.extract_cardinality(&cached.content);
                let lifecycle = self.extract_lifecycle(&cached.content);

                return Ok(RelationshipInterpretation {
                    explanation: cached.content,
                    confidence,
                    from_cache: true,
                    fingerprint: Some(fingerprint.to_string()),
                    cardinality,
                    lifecycle,
                });
            }
        }

        // Generate new explanation
        let prompt = ExplainRelationshipPrompt::new(
            from_table,
            to_table,
            relationship,
            from_table_info,
            to_table_info,
        );
        let messages = prompt.render();

        let request = CompletionRequest::new()
            .messages(messages)
            .temperature(self.config.temperature)
            .max_tokens(self.config.max_tokens)
            .build();

        let response = self.provider.complete(request).await.map_err(|e| {
            DbError::InternalError(format!("LLM completion failed: {}", e))
        })?;

        // Extract metadata from response
        let confidence = self.extract_confidence(&response.content);
        let cardinality = self.extract_cardinality(&response.content);
        let lifecycle = self.extract_lifecycle(&response.content);

        // Cache the result
        if self.config.enable_caching {
            self.knowledge_store.save_explanation(
                workspace_id,
                &entity_id,
                "relationship",
                &response.content,
                fingerprint,
                confidence,
            )?;
        }

        Ok(RelationshipInterpretation {
            explanation: response.content,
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
        let entity_id = format!("implicit_relationships:{}", table.metadata.name);

        // Check cache
        if self.config.enable_caching {
            if let Some(cached) = self
                .knowledge_store
                .get_explanation(workspace_id, &entity_id, fingerprint)?
            {
                return Ok(self.parse_implicit_relationships(&cached.content));
            }
        }

        // Generate new analysis
        let prompt = InferImplicitRelationshipsPrompt::new(table, all_tables);
        let messages = prompt.render();

        let request = CompletionRequest::new()
            .messages(messages)
            .temperature(self.config.temperature)
            .max_tokens(self.config.max_tokens)
            .build();

        let response = self.provider.complete(request).await.map_err(|e| {
            DbError::InternalError(format!("LLM completion failed: {}", e))
        })?;

        // Cache the result
        if self.config.enable_caching {
            self.knowledge_store.save_explanation(
                workspace_id,
                &entity_id,
                "implicit_relationships",
                &response.content,
                fingerprint,
                0.7, // Default confidence for inference
            )?;
        }

        // Parse the response
        let relationships = self.parse_implicit_relationships(&response.content);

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
            if let Some(cached) = self
                .knowledge_store
                .get_explanation(workspace_id, &entity_id, fingerprint)?
            {
                let confidence = self.extract_confidence(&cached.content);
                return Ok(RelationshipInterpretation {
                    explanation: cached.content,
                    confidence,
                    from_cache: true,
                    fingerprint: Some(fingerprint.to_string()),
                    cardinality: None,
                    lifecycle: None,
                });
            }
        }

        // Generate new analysis
        let prompt = ExplainRelationshipNetworkPrompt::new(central_table, related_tables);
        let messages = prompt.render();

        let request = CompletionRequest::new()
            .messages(messages)
            .temperature(self.config.temperature)
            .max_tokens(self.config.max_tokens)
            .build();

        let response = self.provider.complete(request).await.map_err(|e| {
            DbError::InternalError(format!("LLM completion failed: {}", e))
        })?;

        let confidence = self.extract_confidence(&response.content);

        // Cache the result
        if self.config.enable_caching {
            self.knowledge_store.save_explanation(
                workspace_id,
                &entity_id,
                "network",
                &response.content,
                fingerprint,
                confidence,
            )?;
        }

        Ok(RelationshipInterpretation {
            explanation: response.content,
            confidence,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            cardinality: None,
            lifecycle: None,
        })
    }

    /// Extract confidence score from LLM response
    fn extract_confidence(&self, content: &str) -> f32 {
        let content_lower = content.to_lowercase();

        if content_lower.contains("confidence: high")
            || content_lower.contains("confidence**: high")
            || content_lower.contains("high confidence")
        {
            return 0.9;
        }

        if content_lower.contains("confidence: medium")
            || content_lower.contains("confidence**: medium")
            || content_lower.contains("medium confidence")
        {
            return 0.6;
        }

        if content_lower.contains("confidence: low")
            || content_lower.contains("confidence**: low")
            || content_lower.contains("low confidence")
        {
            return 0.3;
        }

        0.5
    }

    /// Extract cardinality from LLM response
    fn extract_cardinality(&self, content: &str) -> Option<RelationshipType> {
        let content_lower = content.to_lowercase();

        if content_lower.contains("one-to-one") {
            Some(RelationshipType::OneToOne)
        } else if content_lower.contains("one-to-many") {
            Some(RelationshipType::OneToMany)
        } else if content_lower.contains("many-to-one") {
            Some(RelationshipType::ManyToOne)
        } else if content_lower.contains("many-to-many") {
            Some(RelationshipType::ManyToMany)
        } else {
            None
        }
    }

    /// Extract lifecycle behavior from LLM response
    fn extract_lifecycle(&self, content: &str) -> Option<String> {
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
    /// - `column_name` → `table_name` (confidence: High/Medium/Low, reason: ...)
    fn parse_implicit_relationships(&self, content: &str) -> Vec<ImplicitRelationship> {
        let mut relationships = Vec::new();

        for line in content.lines() {
            let line = line.trim();
            if !line.starts_with('-') && !line.starts_with('•') {
                continue;
            }

            // Parse format: - `column_name` → `table_name` (confidence: X, reason: Y)
            if let Some(arrow_pos) = line.find('→') {
                let before_arrow = &line[..arrow_pos];
                let after_arrow = &line[arrow_pos + '→'.len_utf8()..];

                // Extract column name
                let column_name = before_arrow
                    .trim()
                    .trim_start_matches('-')
                    .trim_start_matches('•')
                    .trim()
                    .trim_matches('`')
                    .to_string();

                // Extract table name and metadata
                if let Some(paren_pos) = after_arrow.find('(') {
                    let table_name = after_arrow[..paren_pos]
                        .trim()
                        .trim_matches('`')
                        .to_string();

                    let metadata = &after_arrow[paren_pos..];

                    // Extract confidence
                    let confidence = if metadata.to_lowercase().contains("confidence: high") {
                        0.9
                    } else if metadata.to_lowercase().contains("confidence: medium") {
                        0.6
                    } else if metadata.to_lowercase().contains("confidence: low") {
                        0.3
                    } else {
                        0.5
                    };

                    // Extract reason
                    let reason = if let Some(reason_pos) = metadata.find("reason:") {
                        metadata[reason_pos + 7..]
                            .trim()
                            .trim_end_matches(')')
                            .to_string()
                    } else {
                        "No reason provided".to_string()
                    };

                    relationships.push(ImplicitRelationship {
                        column_name,
                        target_table: table_name,
                        confidence,
                        reason,
                    });
                }
            }
        }

        relationships
    }

    /// Clear cached explanations for a workspace
    pub fn clear_cache(&self, workspace_id: &str) -> Result<(), DbError> {
        self.knowledge_store.clear_workspace_cache(workspace_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::metadata::{ColumnMetadata, TableMetadata, TableType};
    use crate::services::schema_snapshot::{
        ColumnSemanticType, EnrichedColumnMetadata, TableRole,
    };
    use async_trait::async_trait;
    use std::sync::Mutex;

    // Mock LLM Provider for testing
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
        ) -> Result<CompletionResponse, Box<dyn std::error::Error + Send + Sync>> {
            let mut responses = self.responses.lock().unwrap();
            if responses.is_empty() {
                return Err("No more mock responses".into());
            }
            let content = responses.remove(0);
            Ok(CompletionResponse {
                content,
                model: "mock".to_string(),
                usage: None,
            })
        }

        async fn stream(
            &self,
            _request: CompletionRequest,
        ) -> Result<
            std::pin::Pin<
                Box<
                    dyn futures::Stream<
                            Item = Result<
                                crate::ai::types::StreamChunk,
                                Box<dyn std::error::Error + Send + Sync>,
                            >,
                        > + Send,
                >,
            >,
            Box<dyn std::error::Error + Send + Sync>,
        > {
            unimplemented!("Streaming not needed for tests")
        }

        fn supports_streaming(&self) -> bool {
            false
        }

        fn context_window(&self) -> usize {
            4096
        }

        fn model_name(&self) -> &str {
            "mock"
        }
    }

    #[tokio::test]
    async fn test_explain_relationship() {
        let mock_response = r#"**Business Meaning**: Posts belong to users, representing authorship.

**Cardinality**: This is a many-to-one relationship - many posts can belong to one user.

**Lifecycle**: Deleting a user would likely cascade to their posts.

**Purpose**: Tracks content ownership and enables filtering posts by author."#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        let agent = RelationshipInferenceAgent::new(provider, knowledge_store);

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
        assert!(result.explanation.contains("many-to-one"));
    }

    #[tokio::test]
    async fn test_infer_implicit_relationships() {
        let mock_response = r#"Based on naming patterns:

- `user_id` → `users` (confidence: High, reason: Column name matches table name pattern)
- `author_id` → `users` (confidence: Medium, reason: Semantic meaning suggests user reference)
- `parent_id` → `posts` (confidence: Medium, reason: Self-referential relationship pattern)"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        let agent = RelationshipInferenceAgent::new(provider, knowledge_store);

        let table = EnrichedTableMetadata {
            metadata: TableMetadata {
                name: "posts".to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: None,
                row_count: Some(100),
            },
            role: TableRole::Transactional,
            columns: vec![],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        };

        let all_tables = vec!["users".to_string(), "posts".to_string()];

        let result = agent
            .infer_implicit_relationships(table, all_tables, "test_workspace", "fingerprint123")
            .await
            .unwrap();

        assert_eq!(result.len(), 3); // All three relationships meet threshold
        assert_eq!(result[0].column_name, "user_id");
        assert_eq!(result[0].target_table, "users");
        assert_eq!(result[0].confidence, 0.9); // High
    }

    #[tokio::test]
    async fn test_confidence_filtering() {
        let mock_response = r#"- `user_id` → `users` (confidence: High, reason: Clear pattern)
- `unknown_id` → `unknown` (confidence: Low, reason: Ambiguous)"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        // Set threshold to 0.6 (Medium or higher)
        let config = RelationshipInferenceConfig {
            min_confidence_threshold: 0.6,
            ..Default::default()
        };

        let agent = RelationshipInferenceAgent::with_config(provider, knowledge_store, config);

        let table = EnrichedTableMetadata {
            metadata: TableMetadata {
                name: "test".to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: None,
                row_count: Some(100),
            },
            role: TableRole::Transactional,
            columns: vec![],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        };

        let result = agent
            .infer_implicit_relationships(
                table,
                vec!["users".to_string()],
                "test_workspace",
                "fingerprint123",
            )
            .await
            .unwrap();

        // Only high confidence relationship should pass threshold
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].column_name, "user_id");
    }

    #[tokio::test]
    async fn test_explain_relationship_network() {
        let mock_response = r#"The `users` table is a central entity in the database.
It has one-to-many relationships with both `posts` and `comments`,
indicating that users create content. High confidence in this analysis."#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        let agent = RelationshipInferenceAgent::new(provider, knowledge_store);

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
        assert_eq!(result.confidence, 0.9); // High confidence
        assert!(result.explanation.contains("central entity"));
    }
}
