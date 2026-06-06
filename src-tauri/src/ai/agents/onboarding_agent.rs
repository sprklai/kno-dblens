//! Onboarding Documentation Synthesis Agent
//!
//! This module provides the `OnboardingAgent` which uses LLM providers
//! to generate comprehensive onboarding documentation for databases.

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;


use crate::ai::prompts::PromptTemplate;
use crate::ai::prompts::onboarding::{
    GenerateOverviewPrompt, GenerateQuickStartPrompt, IdentifyKeyEntitiesPrompt,
    SuggestExplorationPathsPrompt,
};
use crate::ai::provider::LLMProvider;
use crate::ai::types::{CompletionRequest, Message};
use crate::database::error::DbError;
use crate::database::metadata::DatabaseType;
use crate::services::knowledge_store::{EntityType, ExplanationData, KnowledgeStore};
use crate::services::schema_snapshot::{EnrichedTableMetadata, SchemaPattern};

/// Configuration for onboarding agent
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OnboardingConfig {
    /// LLM model to use
    pub model: String,
    /// Temperature for generation (0.0 = deterministic, 1.0 = creative)
    pub temperature: f32,
    /// Maximum tokens per completion
    pub max_tokens: u32,
    /// Enable caching of onboarding documentation
    pub enable_caching: bool,
}

impl Default for OnboardingConfig {
    fn default() -> Self {
        Self {
            model: "openai/gpt-4o".to_string(),
            temperature: 0.3,
            max_tokens: 4000,
            enable_caching: true,
        }
    }
}

impl OnboardingConfig {
    /// Create a new config with the specified model
    pub fn with_model(mut self, model: impl Into<String>) -> Self {
        self.model = model.into();
        self
    }
}

/// Result of onboarding documentation generation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OnboardingResult {
    /// Generated documentation in markdown format
    pub documentation: String,
    /// Whether this result came from cache
    pub from_cache: bool,
    /// Schema fingerprint used for caching
    pub fingerprint: Option<String>,
    /// Confidence score (0.0 - 1.0)
    pub confidence: f32,
}

/// Agent for generating onboarding documentation
///
/// The Onboarding Agent synthesizes database schemas into accessible
/// documentation for new developers, including:
/// - Database overview and purpose
/// - Key entities and their relationships
/// - Common patterns and conventions
/// - Exploration paths and getting started guides
///
/// # Caching
///
/// The agent caches generated documentation using schema fingerprints.
/// When the schema changes, cached documentation is automatically invalidated.
pub struct OnboardingAgent<P: LLMProvider> {
    provider: Arc<P>,
    knowledge_store: Option<Arc<KnowledgeStore>>,
    config: OnboardingConfig,
}

impl<P: LLMProvider> OnboardingAgent<P> {
    /// Create a new onboarding agent
    pub fn new(provider: Arc<P>) -> Self {
        Self {
            provider,
            knowledge_store: None,
            config: OnboardingConfig::default(),
        }
    }

    /// Create a new agent with knowledge store for caching
    pub fn with_knowledge_store(provider: Arc<P>, knowledge_store: Arc<KnowledgeStore>) -> Self {
        Self {
            provider,
            knowledge_store: Some(knowledge_store),
            config: OnboardingConfig::default(),
        }
    }

    /// Create a new agent with custom configuration
    pub fn with_config(mut self, config: OnboardingConfig) -> Self {
        self.config = config;
        self
    }

    /// Generate a comprehensive database overview
    ///
    /// This method creates a high-level overview explaining the database's
    /// purpose, key statistics, core entities, and common patterns.
    ///
    /// # Arguments
    ///
    /// * `database_name` - Name of the database
    /// * `database_type` - Type of database (SQLite, PostgreSQL, etc.)
    /// * `tables` - List of enriched table metadata
    /// * `patterns` - Detected schema patterns
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn generate_overview(
        &self,
        database_name: String,
        _database_type: DatabaseType,
        tables: Vec<EnrichedTableMetadata>,
        patterns: Vec<SchemaPattern>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<OnboardingResult, DbError> {
        let entity_id = format!("onboarding:overview:{}", database_name);

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    return Ok(OnboardingResult {
                        documentation: cached.explanation,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        confidence: cached.confidence.unwrap_or(0.5),
                    });
                }
            }
        }

        // Generate new overview
        let table_count = tables.len();
        let prompt =
            GenerateOverviewPrompt::new(database_name.clone(), table_count, tables, patterns);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        // Extract confidence from the response
        let confidence = Self::extract_confidence(&response.content);

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Table, // Using Table as closest match
                    entity_id: entity_id.clone(),
                    explanation: response.content.clone(),
                    evidence: None,
                    confidence: Some(confidence),
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        Ok(OnboardingResult {
            documentation: response.content,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            confidence,
        })
    }

    /// Generate high-level database overview (insights only, no statistics)
    ///
    /// This method creates a concise overview explaining what the database represents
    /// and its purpose, without including statistics or detailed metrics.
    ///
    /// # Arguments
    ///
    /// * `database_name` - Name of the database
    /// * `tables` - List of enriched table metadata
    /// * `patterns` - Detected schema patterns
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn generate_database_overview(
        &self,
        database_name: String,
        tables: Vec<EnrichedTableMetadata>,
        patterns: Vec<SchemaPattern>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<OnboardingResult, DbError> {
        let entity_id = format!("onboarding:database_overview:{}", database_name);

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    return Ok(OnboardingResult {
                        documentation: cached.explanation,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        confidence: cached.confidence.unwrap_or(0.5),
                    });
                }
            }
        }

        // Create a simplified prompt focusing only on high-level insights
        let system_prompt = r#"You are an expert at creating clear, concise database overviews. Your role is to:

1. Explain what the database represents and its primary purpose
2. Identify the core domain or business area
3. Describe common patterns and conventions
4. Provide high-level context for new developers

Guidelines:
- Focus on WHAT the database represents, not statistics
- Be concise (2-3 paragraphs maximum)
- Avoid mentioning table counts or row counts
- Write in clear, welcoming language
- Help developers quickly understand the database's purpose
- End with a confidence statement: "Confidence: High/Medium/Low"

Confidence levels:
- High: Table names and patterns clearly indicate the database's purpose
- Medium: Table names suggest a purpose but with some ambiguity
- Low: Table names are generic or unclear, making the purpose uncertain"#;

        let user_prompt = format!(
            r#"Database: `{}`

Based on the table names and patterns, provide a high-level overview of what this database represents and its purpose.

Tables present: {}

Detected patterns: {}

Create a brief overview (2-3 paragraphs) explaining:
1. What this database represents
2. The primary purpose or business domain
3. Key characteristics or patterns

Do NOT include statistics like table counts or row counts. Focus only on high-level insights."#,
            database_name,
            tables
                .iter()
                .take(10)
                .map(|t| format!("`{}`", t.metadata.name))
                .collect::<Vec<_>>()
                .join(", "),
            if patterns.is_empty() {
                "None detected".to_string()
            } else {
                patterns
                    .iter()
                    .map(|p| format!("{:?}", p))
                    .collect::<Vec<String>>()
                    .join(", ")
            }
        );

        let messages = vec![
            Message::system(system_prompt),
            Message::user(user_prompt),
        ];

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(1000); // Shorter response for overview

        let response = self.provider.complete(request).await?;

        // Extract confidence before moving response.content
        let confidence = Self::extract_confidence(&response.content);

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Table,
                    entity_id: entity_id.clone(),
                    explanation: response.content.clone(),
                    evidence: None,
                    confidence: Some(confidence),
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        Ok(OnboardingResult {
            documentation: response.content,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            confidence,
        })
    }

    /// Identify the most important tables in the database
    ///
    /// This method analyzes tables to identify key entities based on:
    /// - Centrality (relationship count)
    /// - Business importance (transactional vs. auxiliary)
    /// - Data volume
    /// - Naming conventions
    ///
    /// # Arguments
    ///
    /// * `tables` - List of enriched table metadata
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn identify_key_entities(
        &self,
        tables: Vec<EnrichedTableMetadata>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<OnboardingResult, DbError> {
        let entity_id = "onboarding:key_entities".to_string();

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    return Ok(OnboardingResult {
                        documentation: cached.explanation,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        confidence: cached.confidence.unwrap_or(0.5),
                    });
                }
            }
        }

        // Generate key entities analysis
        let prompt = IdentifyKeyEntitiesPrompt::new(tables);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        // Extract confidence from the response
        let confidence = Self::extract_confidence(&response.content);

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Table,
                    entity_id: entity_id.clone(),
                    explanation: response.content.clone(),
                    evidence: None,
                    confidence: Some(confidence),
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        Ok(OnboardingResult {
            documentation: response.content,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            confidence,
        })
    }

    /// Suggest exploration paths for understanding the database
    ///
    /// This method generates a guided exploration path including:
    /// - Starter queries to get familiar with the data
    /// - Recommended exploration sequence
    /// - Key relationships to understand
    /// - Common use cases
    ///
    /// # Arguments
    ///
    /// * `database_name` - Name of the database
    /// * `key_tables` - List of key table names
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn suggest_exploration_paths(
        &self,
        database_name: String,
        key_tables: Vec<String>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<OnboardingResult, DbError> {
        let entity_id = format!("onboarding:exploration:{}", database_name);

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    return Ok(OnboardingResult {
                        documentation: cached.explanation,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        confidence: cached.confidence.unwrap_or(0.5),
                    });
                }
            }
        }

        // Generate exploration paths
        let prompt = SuggestExplorationPathsPrompt::new(database_name, key_tables);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        // Extract confidence from the response
        let confidence = Self::extract_confidence(&response.content);

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Table,
                    entity_id: entity_id.clone(),
                    explanation: response.content.clone(),
                    evidence: None,
                    confidence: Some(confidence),
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        Ok(OnboardingResult {
            documentation: response.content,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            confidence,
        })
    }

    /// Generate a quick start guide for developers
    ///
    /// This method creates a practical quick start guide including:
    /// - Prerequisites for accessing the database
    /// - First steps for initial exploration
    /// - Common queries developers will need
    /// - Important notes and gotchas
    ///
    /// # Arguments
    ///
    /// * `database_name` - Name of the database
    /// * `database_type` - Type of database
    /// * `key_insights` - Key insights about the database
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn generate_quick_start(
        &self,
        database_name: String,
        database_type: DatabaseType,
        key_insights: String,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<OnboardingResult, DbError> {
        let entity_id = format!("onboarding:quickstart:{}", database_name);

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    return Ok(OnboardingResult {
                        documentation: cached.explanation,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        confidence: cached.confidence.unwrap_or(0.5),
                    });
                }
            }
        }

        // Generate quick start guide
        let db_type_str = format!("{:?}", database_type);
        let prompt = GenerateQuickStartPrompt::new(database_name, db_type_str, key_insights);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        // Extract confidence from the response
        let confidence = Self::extract_confidence(&response.content);

        // Cache the result
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Table,
                    entity_id: entity_id.clone(),
                    explanation: response.content.clone(),
                    evidence: None,
                    confidence: Some(confidence),
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        Ok(OnboardingResult {
            documentation: response.content,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            confidence,
        })
    }

    /// Generate complete onboarding documentation
    ///
    /// This method orchestrates all onboarding methods to create a
    /// comprehensive onboarding document combining:
    /// - Database overview
    /// - Key entities
    /// - Exploration paths
    /// - Quick start guide
    ///
    /// # Arguments
    ///
    /// * `database_name` - Name of the database
    /// * `database_type` - Type of database
    /// * `tables` - List of enriched table metadata
    /// * `patterns` - Detected schema patterns
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn generate_full_onboarding(
        &self,
        database_name: String,
        database_type: DatabaseType,
        tables: Vec<EnrichedTableMetadata>,
        patterns: Vec<SchemaPattern>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<OnboardingResult, DbError> {
        let entity_id = format!("onboarding:full:{}", database_name);

        // Check cache for full documentation
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    return Ok(OnboardingResult {
                        documentation: cached.explanation,
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                        confidence: cached.confidence.unwrap_or(0.5),
                    });
                }
            }
        }

        // Generate all sections
        let overview = self
            .generate_overview(
                database_name.clone(),
                database_type.clone(),
                tables.clone(),
                patterns.clone(),
                workspace_id,
                fingerprint,
            )
            .await?;

        let key_entities = self
            .identify_key_entities(tables.clone(), workspace_id, fingerprint)
            .await?;

        // Extract key table names for exploration paths
        let key_tables: Vec<String> = tables
            .iter()
            .take(7)
            .map(|t| t.metadata.name.clone())
            .collect();

        let exploration = self
            .suggest_exploration_paths(database_name.clone(), key_tables, workspace_id, fingerprint)
            .await?;

        let quick_start = self
            .generate_quick_start(
                database_name.clone(),
                database_type,
                "Database overview and key entities identified".to_string(),
                workspace_id,
                fingerprint,
            )
            .await?;

        // Combine all sections
        let full_documentation = format!(
            "{}\n\n---\n\n{}\n\n---\n\n{}\n\n---\n\n{}",
            overview.documentation,
            key_entities.documentation,
            exploration.documentation,
            quick_start.documentation
        );

        // Calculate average confidence from all sections
        let avg_confidence = (overview.confidence
            + key_entities.confidence
            + exploration.confidence
            + quick_start.confidence) / 4.0;

        // Cache the full documentation
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                let explanation_data = ExplanationData {
                    id: Uuid::new_v4().to_string(),
                    entity_type: EntityType::Table,
                    entity_id: entity_id.clone(),
                    explanation: full_documentation.clone(),
                    evidence: None,
                    confidence: Some(avg_confidence),
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        Ok(OnboardingResult {
            documentation: full_documentation,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
            confidence: avg_confidence,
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

    /// Clear cached onboarding documentation for a workspace
    pub fn clear_cache(&self, workspace_id: &str) -> Result<usize, DbError> {
        if let Some(ref store) = self.knowledge_store {
            store.clear_workspace_cache(workspace_id)
        } else {
            Ok(0)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::provider::{Result, StreamResponse};
    use crate::ai::types::{CompletionResponse, StreamChunk};
    use crate::database::metadata::{TableMetadata, TableType};
    use crate::services::schema_snapshot::TableRole;
    use async_trait::async_trait;
    use futures::stream;

    // Mock LLM provider for testing
    struct MockProvider {
        response: String,
    }

    #[async_trait]
    impl LLMProvider for MockProvider {
        async fn complete(&self, _request: CompletionRequest) -> Result<CompletionResponse> {
            Ok(CompletionResponse {
                content: self.response.clone(),
                model: "mock".to_string(),
                usage: None,
                finish_reason: Some("stop".to_string()),
            })
        }

        async fn stream(&self, _request: CompletionRequest) -> Result<StreamResponse> {
            let chunk = StreamChunk {
                delta: self.response.clone(),
                is_final: true,
                finish_reason: Some("stop".to_string()),
            };
            Ok(Box::pin(stream::once(async move { Ok(chunk) })))
        }

        fn context_limit(&self) -> usize {
            128000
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
            columns: vec![],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        }
    }

    #[tokio::test]
    async fn test_generate_overview() {
        let provider = Arc::new(MockProvider {
            response: "# Database Overview\n\nThis is a test database.".to_string(),
        });

        let agent = OnboardingAgent::new(provider);

        let tables = vec![create_test_table("users"), create_test_table("posts")];
        let patterns = vec![SchemaPattern::SoftDeletes];

        let result = agent
            .generate_overview(
                "test_db".to_string(),
                DatabaseType::SQLite,
                tables,
                patterns,
                "workspace1",
                "fingerprint1",
            )
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert!(result.documentation.contains("Database Overview"));
    }

    #[tokio::test]
    async fn test_identify_key_entities() {
        let provider = Arc::new(MockProvider {
            response: "## Key Entities\n\n1. users\n2. posts".to_string(),
        });

        let agent = OnboardingAgent::new(provider);

        let tables = vec![create_test_table("users"), create_test_table("posts")];

        let result = agent
            .identify_key_entities(tables, "workspace1", "fingerprint1")
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert!(result.documentation.contains("Key Entities"));
    }

    #[tokio::test]
    async fn test_suggest_exploration_paths() {
        let provider = Arc::new(MockProvider {
            response: "## Exploration Path\n\n1. Start with users table".to_string(),
        });

        let agent = OnboardingAgent::new(provider);

        let key_tables = vec!["users".to_string(), "posts".to_string()];

        let result = agent
            .suggest_exploration_paths(
                "test_db".to_string(),
                key_tables,
                "workspace1",
                "fingerprint1",
            )
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert!(result.documentation.contains("Exploration Path"));
    }

    #[tokio::test]
    async fn test_generate_quick_start() {
        let provider = Arc::new(MockProvider {
            response: "# Quick Start Guide\n\n## Prerequisites\n\nInstall SQLite.".to_string(),
        });

        let agent = OnboardingAgent::new(provider);

        let result = agent
            .generate_quick_start(
                "test_db".to_string(),
                DatabaseType::SQLite,
                "User-centric database".to_string(),
                "workspace1",
                "fingerprint1",
            )
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert!(result.documentation.contains("Quick Start Guide"));
    }

    #[tokio::test]
    async fn test_generate_full_onboarding() {
        let provider = Arc::new(MockProvider {
            response: "Generated section".to_string(),
        });

        let agent = OnboardingAgent::new(provider);

        let tables = vec![create_test_table("users")];
        let patterns = vec![];

        let result = agent
            .generate_full_onboarding(
                "test_db".to_string(),
                DatabaseType::SQLite,
                tables,
                patterns,
                "workspace1",
                "fingerprint1",
            )
            .await
            .unwrap();

        assert!(!result.from_cache);
        // Should contain multiple sections separated by ---
        assert!(result.documentation.contains("---"));
    }

    #[tokio::test]
    async fn test_custom_config() {
        let provider = Arc::new(MockProvider {
            response: "Test response".to_string(),
        });

        let config = OnboardingConfig::default().with_model("custom/model");

        let agent = OnboardingAgent::new(provider).with_config(config.clone());

        assert_eq!(agent.config.model, "custom/model");
    }
}
