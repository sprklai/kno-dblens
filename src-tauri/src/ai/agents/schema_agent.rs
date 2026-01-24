//! Schema Interpretation Agent
//!
//! This module provides the `SchemaInterpretationAgent` which uses LLM providers
//! to generate explanations for database tables and columns.

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::ai::prompts::PromptTemplate;
use crate::ai::prompts::schema::{ExplainColumnPrompt, ExplainTablePrompt, IdentifyPatternsPrompt};
use crate::ai::provider::LLMProvider;
use crate::ai::types::CompletionRequest;
use crate::ai::verbosity::Verbosity;
use crate::database::error::DbError;
use crate::services::knowledge_store::{EntityType, ExplanationData, KnowledgeStore};
use crate::services::schema_snapshot::{EnrichedColumnMetadata, EnrichedTableMetadata};

/// Configuration for schema interpretation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaInterpretationConfig {
    /// Model to use for completions
    pub model: String,
    /// Temperature for LLM completions (0.0 - 1.0)
    pub temperature: f32,
    /// Maximum tokens for completions
    pub max_tokens: u32,
    /// Whether to cache explanations
    pub enable_caching: bool,
}

impl Default for SchemaInterpretationConfig {
    fn default() -> Self {
        Self {
            model: "anthropic/claude-sonnet-4.5".to_string(),
            temperature: 0.3, // Lower temperature for more deterministic explanations
            max_tokens: 2000,
            enable_caching: true,
        }
    }
}

impl SchemaInterpretationConfig {
    /// Create a new config with the specified model
    pub fn with_model(model: impl Into<String>) -> Self {
        Self {
            model: model.into(),
            ..Default::default()
        }
    }
}

/// Result of a schema interpretation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InterpretationResult {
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
}

/// Agent for interpreting database schema and providing explanations
///
/// The Schema Interpretation Agent analyzes database tables and columns
/// using LLM providers to generate human-readable explanations of:
/// - What tables represent
/// - Column purposes and semantics
/// - Database-wide patterns and conventions
///
/// # Multi-Stage Processing
///
/// For table explanations, the agent uses a multi-stage approach:
/// 1. **Pattern Extraction**: Extract naming patterns, column types, and constraints
/// 2. **Role Inference**: Determine the semantic role of the table
/// 3. **Explanation Synthesis**: Generate human-readable explanation
/// 4. **Evidence Linking**: Link explanations to specific schema evidence
///
/// # Caching
///
/// The agent caches explanations using schema fingerprints for invalidation.
/// When the schema changes (fingerprint changes), cached explanations are
/// automatically invalidated.
///
/// # Verbosity
///
/// The agent uses a verbosity setting to control the detail level of explanations:
/// - **Concise**: 1-2 sentences, essential purpose only
/// - **Balanced**: 3-4 sentences, purpose and key details (default)
/// - **Detailed**: 6-8 sentences, including usage patterns and edge cases
pub struct SchemaInterpretationAgent {
    provider: Arc<dyn LLMProvider>,
    knowledge_store: Option<Arc<KnowledgeStore>>,
    config: SchemaInterpretationConfig,
    verbosity: Verbosity,
}

impl SchemaInterpretationAgent {
    /// Create a new schema interpretation agent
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

    /// Create a new agent with custom configuration
    pub fn with_config(mut self, config: SchemaInterpretationConfig) -> Self {
        self.config = config;
        self
    }

    /// Set the verbosity level for explanations
    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    /// Explain what a database table represents
    ///
    /// This method:
    /// 1. Checks the cache for existing explanations (if caching enabled)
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
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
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

        // Stage 2: Generate new explanation using multi-stage prompting
        let prompt = ExplainTablePrompt::new(table.clone()).with_verbosity(self.verbosity);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        // Stage 3: Extract confidence and evidence
        let confidence = Self::extract_confidence(&response.content);
        let evidence = Self::extract_evidence(&response.content, &table);

        // Stage 4: Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Table,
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
        column: EnrichedColumnMetadata,
        related_columns: Vec<EnrichedColumnMetadata>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<InterpretationResult, DbError> {
        let entity_id = format!("column:{}.{}", table_name, column.metadata.name);

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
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

        // Generate new explanation
        let column_name = column.metadata.name.clone();
        let prompt = ExplainColumnPrompt::new(table_name.clone(), column, related_columns)
            .with_verbosity(self.verbosity);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        let confidence = Self::extract_confidence(&response.content);
        let evidence = vec![format!("column:{}.{}", table_name, column_name)];

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Column,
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
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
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

        // Generate new analysis
        let table_names: Vec<String> = tables.iter().map(|t| t.metadata.name.clone()).collect();
        let prompt = IdentifyPatternsPrompt::new(tables);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        let confidence = Self::extract_confidence(&response.content);
        let evidence: Vec<String> = table_names
            .iter()
            .map(|name| format!("table:{}", name))
            .collect();

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Table, // Use Table as patterns span tables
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
    fn extract_confidence(content: &str) -> f32 {
        let content_lower = content.to_lowercase();

        // Look for explicit confidence statements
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

        // Default to medium confidence if not specified
        0.5
    }

    /// Extract evidence citations from the LLM response
    ///
    /// Looks for references to schema elements mentioned in the response
    /// and matches them against the actual table structure.
    fn extract_evidence(content: &str, table: &EnrichedTableMetadata) -> Vec<String> {
        let mut evidence = Vec::new();

        // Always include the table itself
        evidence.push(format!("table:{}", table.metadata.name));

        // Check for column mentions
        for col in &table.columns {
            let col_name = &col.metadata.name;
            if content.contains(col_name) || content.contains(&format!("`{}`", col_name)) {
                evidence.push(format!("column:{}.{}", table.metadata.name, col_name));
            }
        }

        // Check for constraint mentions
        for constraint in &table.constraints {
            if content.contains(&constraint.name) {
                evidence.push(format!("constraint:{}", constraint.name));
            }
        }

        // Check for index mentions
        for index in &table.indexes {
            if content.contains(&index.name) {
                evidence.push(format!("index:{}", index.name));
            }
        }

        evidence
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
    use crate::services::schema_snapshot::{ColumnSemanticType, TableRole};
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
            columns: vec![
                create_test_column("id", "INTEGER", false),
                create_test_column("email", "VARCHAR(255)", false),
            ],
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

    #[test]
    fn test_confidence_extraction() {
        assert_eq!(
            SchemaInterpretationAgent::<MockLLMProvider>::extract_confidence(
                "**Confidence**: High - very certain"
            ),
            0.9
        );
        assert_eq!(
            SchemaInterpretationAgent::<MockLLMProvider>::extract_confidence(
                "Confidence: Medium - somewhat certain"
            ),
            0.6
        );
        assert_eq!(
            SchemaInterpretationAgent::<MockLLMProvider>::extract_confidence(
                "Low confidence due to ambiguity"
            ),
            0.3
        );
        assert_eq!(
            SchemaInterpretationAgent::<MockLLMProvider>::extract_confidence(
                "No confidence mentioned"
            ),
            0.5
        );
    }

    #[test]
    fn test_evidence_extraction() {
        let table = create_test_table();
        let content = "The `id` column is the primary key. The `email` column stores user emails.";

        let evidence =
            SchemaInterpretationAgent::<MockLLMProvider>::extract_evidence(content, &table);

        assert!(evidence.contains(&"table:users".to_string()));
        assert!(evidence.contains(&"column:users.id".to_string()));
        assert!(evidence.contains(&"column:users.email".to_string()));
    }

    #[tokio::test]
    async fn test_explain_table_without_cache() {
        let mock_response = r#"**Purpose**: This table stores user account information.

**Key Observations**:
- Primary key `id` suggests unique user identification
- The `email` column stores user email addresses
- Transactional role suggests core business entity

**Confidence**: High - Based on table name, structure, and role"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = SchemaInterpretationAgent::new(provider);

        let table = create_test_table();
        let result = agent
            .explain_table(table, "test_workspace", "fingerprint123")
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert_eq!(result.confidence, 0.9); // High confidence
        assert!(result.explanation.contains("user account"));
        assert!(result.evidence.contains(&"table:users".to_string()));
    }

    #[tokio::test]
    async fn test_explain_column() {
        let mock_response =
            "The email column stores user email addresses. Medium confidence based on naming.";

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = SchemaInterpretationAgent::new(provider);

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
    async fn test_identify_patterns() {
        let mock_response = r#"**Naming Conventions**: Tables use snake_case naming.

**Common Patterns**:
- All tables have an `id` primary key
- Timestamp columns follow `*_at` pattern

**Confidence**: High - Clear patterns detected"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = SchemaInterpretationAgent::new(provider);

        let tables = vec![create_test_table()];
        let result = agent
            .identify_patterns(tables, "test_workspace", "fingerprint123")
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert_eq!(result.confidence, 0.9);
        assert!(result.explanation.contains("snake_case"));
    }

    #[test]
    fn test_config_default() {
        let config = SchemaInterpretationConfig::default();

        assert_eq!(config.model, "anthropic/claude-sonnet-4.5");
        assert_eq!(config.temperature, 0.3);
        assert_eq!(config.max_tokens, 2000);
        assert!(config.enable_caching);
    }

    #[test]
    fn test_config_with_model() {
        let config = SchemaInterpretationConfig::with_model("openai/gpt-4o");

        assert_eq!(config.model, "openai/gpt-4o");
        assert_eq!(config.temperature, 0.3);
    }
}
