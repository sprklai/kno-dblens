use crate::ai::prompts::schema::{ExplainColumnPrompt, ExplainTablePrompt, IdentifyPatternsPrompt};
use crate::ai::prompts::PromptTemplate;
use crate::ai::provider::LLMProvider;
use crate::ai::types::{CompletionRequest, CompletionResponse};
use crate::database::error::DbError;
use crate::services::knowledge_store::KnowledgeStore;
use crate::services::schema_snapshot::EnrichedTableMetadata;
use std::sync::Arc;

/// Configuration for schema interpretation
#[derive(Debug, Clone)]
pub struct SchemaInterpretationConfig {
    /// Temperature for LLM completions (0.0 - 1.0)
    pub temperature: f32,
    /// Maximum tokens for completions
    pub max_tokens: usize,
    /// Whether to cache explanations
    pub enable_caching: bool,
}

impl Default for SchemaInterpretationConfig {
    fn default() -> Self {
        Self {
            temperature: 0.3, // Lower temperature for more deterministic explanations
            max_tokens: 2000,
            enable_caching: true,
        }
    }
}

/// Result of a schema interpretation
#[derive(Debug, Clone)]
pub struct InterpretationResult {
    /// The explanation text
    pub explanation: String,
    /// Confidence score (0.0 - 1.0)
    pub confidence: f32,
    /// Whether this result came from cache
    pub from_cache: bool,
    /// The fingerprint used for caching
    pub fingerprint: Option<String>,
}

/// Agent for interpreting database schema and providing explanations
pub struct SchemaInterpretationAgent {
    provider: Arc<dyn LLMProvider>,
    knowledge_store: Arc<KnowledgeStore>,
    config: SchemaInterpretationConfig,
}

impl SchemaInterpretationAgent {
    /// Create a new schema interpretation agent
    pub fn new(
        provider: Arc<dyn LLMProvider>,
        knowledge_store: Arc<KnowledgeStore>,
    ) -> Self {
        Self {
            provider,
            knowledge_store,
            config: SchemaInterpretationConfig::default(),
        }
    }

    /// Create a new agent with custom configuration
    pub fn with_config(
        provider: Arc<dyn LLMProvider>,
        knowledge_store: Arc<KnowledgeStore>,
        config: SchemaInterpretationConfig,
    ) -> Self {
        Self {
            provider,
            knowledge_store,
            config,
        }
    }

    /// Explain what a database table represents
    ///
    /// This method:
    /// 1. Checks the cache for existing explanations
    /// 2. If not cached, generates a new explanation using the LLM
    /// 3. Extracts confidence from the LLM response
    /// 4. Caches the result for future use
    ///
    /// # Arguments
    ///
    /// * `table` - Enriched table metadata
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    ///
    /// # Returns
    ///
    /// An `InterpretationResult` containing the explanation and metadata
    pub async fn explain_table(
        &self,
        table: EnrichedTableMetadata,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<InterpretationResult, DbError> {
        let entity_id = format!("table:{}", table.metadata.name);

        // Stage 1: Check cache
        if self.config.enable_caching {
            if let Some(cached) = self
                .knowledge_store
                .get_explanation(workspace_id, &entity_id, fingerprint)?
            {
                let confidence = self.extract_confidence(&cached.content);
                return Ok(InterpretationResult {
                    explanation: cached.content,
                    confidence,
                    from_cache: true,
                    fingerprint: Some(fingerprint.to_string()),
                });
            }
        }

        // Stage 2: Generate new explanation
        let prompt = ExplainTablePrompt::new(table);
        let messages = prompt.render();

        let request = CompletionRequest::new()
            .messages(messages)
            .temperature(self.config.temperature)
            .max_tokens(self.config.max_tokens)
            .build();

        let response = self.provider.complete(request).await.map_err(|e| {
            DbError::InternalError(format!("LLM completion failed: {}", e))
        })?;

        // Stage 3: Extract confidence score
        let confidence = self.extract_confidence(&response.content);

        // Stage 4: Cache the result
        if self.config.enable_caching {
            self.knowledge_store.save_explanation(
                workspace_id,
                &entity_id,
                "table",
                &response.content,
                fingerprint,
                confidence,
            )?;
        }

        Ok(InterpretationResult {
            explanation: response.content,
            confidence,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
        })
    }

    /// Explain what a database column represents
    ///
    /// Similar to `explain_table()`, but for individual columns.
    ///
    /// # Arguments
    ///
    /// * `table_name` - Name of the table containing the column
    /// * `column` - The column metadata
    /// * `related_columns` - Related columns for context
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn explain_column(
        &self,
        table_name: String,
        column: crate::services::schema_snapshot::EnrichedColumnMetadata,
        related_columns: Vec<crate::services::schema_snapshot::EnrichedColumnMetadata>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<InterpretationResult, DbError> {
        let entity_id = format!("column:{}.{}", table_name, column.metadata.name);

        // Check cache
        if self.config.enable_caching {
            if let Some(cached) = self
                .knowledge_store
                .get_explanation(workspace_id, &entity_id, fingerprint)?
            {
                let confidence = self.extract_confidence(&cached.content);
                return Ok(InterpretationResult {
                    explanation: cached.content,
                    confidence,
                    from_cache: true,
                    fingerprint: Some(fingerprint.to_string()),
                });
            }
        }

        // Generate new explanation
        let prompt = ExplainColumnPrompt::new(table_name, column, related_columns);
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
                "column",
                &response.content,
                fingerprint,
                confidence,
            )?;
        }

        Ok(InterpretationResult {
            explanation: response.content,
            confidence,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
        })
    }

    /// Identify patterns across multiple tables
    ///
    /// This method analyzes naming conventions and common patterns
    /// across the database schema.
    ///
    /// # Arguments
    ///
    /// * `tables` - List of enriched table metadata
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn identify_patterns(
        &self,
        tables: Vec<EnrichedTableMetadata>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<InterpretationResult, DbError> {
        let entity_id = "patterns:database".to_string();

        // Check cache
        if self.config.enable_caching {
            if let Some(cached) = self
                .knowledge_store
                .get_explanation(workspace_id, &entity_id, fingerprint)?
            {
                let confidence = self.extract_confidence(&cached.content);
                return Ok(InterpretationResult {
                    explanation: cached.content,
                    confidence,
                    from_cache: true,
                    fingerprint: Some(fingerprint.to_string()),
                });
            }
        }

        // Generate new analysis
        let prompt = IdentifyPatternsPrompt::new(tables);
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
                "patterns",
                &response.content,
                fingerprint,
                confidence,
            )?;
        }

        Ok(InterpretationResult {
            explanation: response.content,
            confidence,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
        })
    }

    /// Extract confidence score from LLM response
    ///
    /// Looks for patterns like:
    /// - "**Confidence**: High"
    /// - "Confidence: Medium"
    /// - "High confidence"
    ///
    /// Returns a score between 0.0 and 1.0:
    /// - High: 0.9
    /// - Medium: 0.6
    /// - Low: 0.3
    /// - Unknown: 0.5 (default)
    fn extract_confidence(&self, content: &str) -> f32 {
        let content_lower = content.to_lowercase();

        // Look for explicit confidence statements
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

        // Default to medium confidence if not specified
        0.5
    }

    /// Clear cached explanations for a workspace
    pub fn clear_cache(&self, workspace_id: &str) -> Result<(), DbError> {
        self.knowledge_store.clear_workspace_cache(workspace_id)
    }

    /// Invalidate cache based on fingerprint
    pub fn invalidate_cache(
        &self,
        workspace_id: &str,
        old_fingerprint: &str,
    ) -> Result<(), DbError> {
        self.knowledge_store
            .invalidate_by_fingerprint(workspace_id, old_fingerprint)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::types::{Message, MessageRole};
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

    fn create_test_table() -> EnrichedTableMetadata {
        EnrichedTableMetadata {
            metadata: TableMetadata {
                name: "users".to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: Some("User accounts".to_string()),
                row_count: Some(1000),
            },
            role: TableRole::Transactional,
            columns: vec![create_test_column("id", "INTEGER", false)],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        }
    }

    fn create_test_column(
        name: &str,
        data_type: &str,
        is_nullable: bool,
    ) -> EnrichedColumnMetadata {
        EnrichedColumnMetadata {
            metadata: ColumnMetadata {
                name: name.to_string(),
                table_name: "users".to_string(),
                data_type: data_type.to_string(),
                is_nullable,
                is_primary_key: name == "id",
                default_value: None,
                comment: None,
                ordinal_position: 1,
            },
            semantic_type: if name == "id" {
                ColumnSemanticType::PrimaryKey
            } else {
                ColumnSemanticType::Regular
            },
            is_foreign_key: false,
            stats: None,
        }
    }

    #[tokio::test]
    async fn test_explain_table() {
        let mock_response = r#"**Purpose**: This table stores user account information.

**Key Observations**:
- Primary key `id` suggests unique user identification
- Table has 1000 rows indicating active usage
- Transactional role suggests core business entity

**Confidence**: High - Based on table name, structure, and role"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        let agent = SchemaInterpretationAgent::new(provider, knowledge_store);

        let table = create_test_table();
        let result = agent
            .explain_table(table, "test_workspace", "fingerprint123")
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert_eq!(result.confidence, 0.9); // High confidence
        assert!(result.explanation.contains("user account"));
    }

    #[tokio::test]
    async fn test_explain_table_caching() {
        let mock_response = "Test explanation";

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        let agent = SchemaInterpretationAgent::new(provider, knowledge_store);

        let table = create_test_table();

        // First call - should hit LLM
        let result1 = agent
            .explain_table(table.clone(), "test_workspace", "fingerprint123")
            .await
            .unwrap();
        assert!(!result1.from_cache);

        // Second call - should hit cache
        let result2 = agent
            .explain_table(table, "test_workspace", "fingerprint123")
            .await
            .unwrap();
        assert!(result2.from_cache);
        assert_eq!(result1.explanation, result2.explanation);
    }

    #[tokio::test]
    async fn test_explain_column() {
        let mock_response =
            "The email column stores user email addresses. Medium confidence based on column name and type.";

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        let agent = SchemaInterpretationAgent::new(provider, knowledge_store);

        let column = create_test_column("email", "VARCHAR(255)", false);
        let result = agent
            .explain_column(
                "users".to_string(),
                column,
                vec![],
                "test_workspace",
                "fingerprint123",
            )
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert_eq!(result.confidence, 0.6); // Medium confidence
        assert!(result.explanation.contains("email"));
    }

    #[tokio::test]
    async fn test_confidence_extraction() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        let agent = SchemaInterpretationAgent::new(provider, knowledge_store);

        assert_eq!(
            agent.extract_confidence("**Confidence**: High - very certain"),
            0.9
        );
        assert_eq!(
            agent.extract_confidence("Confidence: Medium - somewhat certain"),
            0.6
        );
        assert_eq!(
            agent.extract_confidence("Low confidence due to ambiguity"),
            0.3
        );
        assert_eq!(agent.extract_confidence("No confidence mentioned"), 0.5);
    }

    #[tokio::test]
    async fn test_cache_invalidation() {
        let mock_responses = vec!["Response 1".to_string(), "Response 2".to_string()];

        let provider = Arc::new(MockLLMProvider::new(mock_responses));
        let knowledge_store = Arc::new(KnowledgeStore::new(":memory:").unwrap());

        let agent = SchemaInterpretationAgent::new(provider, knowledge_store);

        let table = create_test_table();

        // First call with fingerprint1
        let result1 = agent
            .explain_table(table.clone(), "test_workspace", "fingerprint1")
            .await
            .unwrap();
        assert_eq!(result1.explanation, "Response 1");

        // Second call with same fingerprint - should use cache
        let result2 = agent
            .explain_table(table.clone(), "test_workspace", "fingerprint1")
            .await
            .unwrap();
        assert!(result2.from_cache);
        assert_eq!(result2.explanation, "Response 1");

        // Third call with different fingerprint - should call LLM again
        let result3 = agent
            .explain_table(table, "test_workspace", "fingerprint2")
            .await
            .unwrap();
        assert!(!result3.from_cache);
        assert_eq!(result3.explanation, "Response 2");
    }
}
