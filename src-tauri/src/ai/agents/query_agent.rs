//! Query Explanation Agent
//!
//! This module provides the `QueryExplanationAgent` which uses SQL parsing and LLM providers
//! to explain SQL queries, compare queries, and identify optimization opportunities.

use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlparser::ast::{
    Expr, GroupByExpr, JoinConstraint, JoinOperator, ObjectName, Query, SelectItem, SetExpr,
    Statement, TableFactor, TableWithJoins,
};
use sqlparser::dialect::SQLiteDialect;
use sqlparser::parser::Parser;
use std::collections::HashSet;
use std::sync::Arc;
use uuid::Uuid;

use crate::ai::prompts::PromptTemplate;
use crate::ai::prompts::query::{CompareQueriesPrompt, ExplainQueryPrompt, OptimizeQueryPrompt};
use crate::ai::provider::LLMProvider;
use crate::ai::types::CompletionRequest;
use crate::ai::verbosity::Verbosity;
use crate::database::error::DbError;
use crate::services::knowledge_store::{EntityType, ExplanationData, KnowledgeStore};

/// Configuration for query explanation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QueryExplanationConfig {
    /// Model to use for completions
    pub model: String,
    /// Temperature for LLM completions (0.0 - 1.0)
    pub temperature: f32,
    /// Maximum tokens for completions
    pub max_tokens: u32,
    /// Whether to cache explanations
    pub enable_caching: bool,
    /// Whether to enforce read-only queries
    pub enforce_read_only: bool,
}

impl Default for QueryExplanationConfig {
    fn default() -> Self {
        Self {
            model: "anthropic/claude-sonnet-4.5".to_string(),
            temperature: 0.3,
            max_tokens: 2000,
            enable_caching: true,
            enforce_read_only: true,
        }
    }
}

impl QueryExplanationConfig {
    /// Create a new config with the specified model
    pub fn with_model(model: impl Into<String>) -> Self {
        Self {
            model: model.into(),
            ..Default::default()
        }
    }
}

/// Parsed query structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QueryStructure {
    /// Tables referenced in the query
    pub tables: Vec<String>,
    /// Columns selected (if identifiable)
    pub columns: Vec<String>,
    /// Join types used
    pub joins: Vec<JoinInfo>,
    /// Whether the query has a WHERE clause
    pub has_where: bool,
    /// Whether the query has GROUP BY
    pub has_group_by: bool,
    /// Whether the query has ORDER BY
    pub has_order_by: bool,
    /// Whether the query has LIMIT
    pub has_limit: bool,
    /// Whether the query has aggregations
    pub has_aggregations: bool,
    /// Whether the query has subqueries
    pub has_subqueries: bool,
    /// Query type (SELECT, INSERT, UPDATE, DELETE, etc.)
    pub query_type: QueryType,
}

/// Information about a join in the query
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JoinInfo {
    /// Type of join (INNER, LEFT, RIGHT, etc.)
    pub join_type: String,
    /// Table being joined
    pub table: String,
    /// Join condition (if available)
    pub condition: Option<String>,
}

/// Type of SQL query
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum QueryType {
    Select,
    Insert,
    Update,
    Delete,
    CreateTable,
    AlterTable,
    DropTable,
    Other,
}

impl QueryType {
    /// Check if this query type is read-only
    pub fn is_read_only(&self) -> bool {
        matches!(self, QueryType::Select)
    }

    /// Get a human-readable name
    pub fn as_str(&self) -> &str {
        match self {
            QueryType::Select => "SELECT",
            QueryType::Insert => "INSERT",
            QueryType::Update => "UPDATE",
            QueryType::Delete => "DELETE",
            QueryType::CreateTable => "CREATE TABLE",
            QueryType::AlterTable => "ALTER TABLE",
            QueryType::DropTable => "DROP TABLE",
            QueryType::Other => "OTHER",
        }
    }
}

/// Result of a query explanation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QueryExplanation {
    /// The original SQL query
    pub sql: String,
    /// Parsed query structure
    pub structure: QueryStructure,
    /// LLM-generated explanation
    pub explanation: String,
    /// Confidence score (0.0 - 1.0)
    pub confidence: f32,
    /// Whether this result came from cache
    pub from_cache: bool,
    /// The fingerprint used for caching
    pub fingerprint: Option<String>,
}

/// Result of comparing two queries
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QueryComparison {
    /// First query structure
    pub query1_structure: QueryStructure,
    /// Second query structure
    pub query2_structure: QueryStructure,
    /// Structural differences
    pub structural_diff: StructuralDiff,
    /// LLM-generated comparison explanation
    pub explanation: String,
    /// Confidence score (0.0 - 1.0)
    pub confidence: f32,
}

/// Structural differences between two queries
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StructuralDiff {
    /// Tables added in query2
    pub tables_added: Vec<String>,
    /// Tables removed in query2
    pub tables_removed: Vec<String>,
    /// Joins changed
    pub joins_changed: bool,
    /// WHERE clause changed
    pub where_changed: bool,
    /// GROUP BY changed
    pub group_by_changed: bool,
    /// ORDER BY changed
    pub order_by_changed: bool,
}

/// Agent for explaining SQL queries
///
/// The Query Explanation Agent parses SQL queries and uses LLM providers
/// to generate human-readable explanations. It can:
/// - Parse and validate SQL queries
/// - Extract query structure (tables, joins, filters, aggregations)
/// - Generate natural language explanations
/// - Compare two queries and explain differences
/// - Suggest query optimizations
///
/// # Safety
///
/// By default, the agent enforces read-only mode and rejects non-SELECT queries.
/// This can be disabled via configuration for analysis purposes only.
pub struct QueryExplanationAgent {
    provider: Arc<dyn LLMProvider>,
    knowledge_store: Option<Arc<KnowledgeStore>>,
    config: QueryExplanationConfig,
    verbosity: Verbosity,
}

impl QueryExplanationAgent {
    /// Create a new query explanation agent
    pub fn new(provider: Arc<dyn LLMProvider>) -> Self {
        Self {
            provider,
            knowledge_store: None,
            config: QueryExplanationConfig::default(),
            verbosity: Verbosity::default(),
        }
    }

    /// Create a new agent with knowledge store for caching
    pub fn with_knowledge_store(provider: Arc<dyn LLMProvider>, knowledge_store: Arc<KnowledgeStore>) -> Self {
        Self {
            provider,
            knowledge_store: Some(knowledge_store),
            config: QueryExplanationConfig::default(),
            verbosity: Verbosity::default(),
        }
    }

    /// Create a new agent with custom configuration
    pub fn with_config(mut self, config: QueryExplanationConfig) -> Self {
        self.config = config;
        self
    }

    /// Set the verbosity level for explanations
    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    /// Parse a SQL query and extract its structure
    ///
    /// # Arguments
    ///
    /// * `sql` - The SQL query to parse
    ///
    /// # Returns
    ///
    /// A `QueryStructure` containing information about the query components
    pub fn parse_query(&self, sql: &str) -> Result<QueryStructure, DbError> {
        let dialect = SQLiteDialect {};
        let statements = Parser::parse_sql(&dialect, sql)
            .map_err(|e| DbError::InvalidData(format!("Failed to parse SQL: {}", e)))?;

        if statements.is_empty() {
            return Err(DbError::InvalidData("No SQL statements found".to_string()));
        }

        let statement = &statements[0];
        self.analyze_statement(statement)
    }

    /// Validate that a query is read-only (SELECT only)
    ///
    /// # Arguments
    ///
    /// * `sql` - The SQL query to validate
    ///
    /// # Returns
    ///
    /// `Ok(())` if the query is read-only, `Err` otherwise
    pub fn validate_read_only(&self, sql: &str) -> Result<(), DbError> {
        let structure = self.parse_query(sql)?;

        if !structure.query_type.is_read_only() {
            return Err(DbError::InvalidData(format!(
                "Query type {} is not allowed. Only SELECT queries are permitted for safety.",
                structure.query_type.as_str()
            )));
        }

        Ok(())
    }

    /// Explain a SQL query
    ///
    /// This method:
    /// 1. Parses the SQL to extract structure
    /// 2. Validates read-only (if configured)
    /// 3. Checks the cache for existing explanations
    /// 4. Generates a new explanation using the LLM
    /// 5. Caches the result
    ///
    /// # Arguments
    ///
    /// * `sql` - The SQL query to explain
    /// * `context` - Optional context about the query
    /// * `workspace_id` - Workspace ID for caching
    /// * `fingerprint` - Schema fingerprint for cache invalidation
    pub async fn explain_query(
        &self,
        sql: &str,
        context: Option<String>,
        workspace_id: &str,
        fingerprint: &str,
    ) -> Result<QueryExplanation, DbError> {
        // Parse and validate
        let structure = self.parse_query(sql)?;

        if self.config.enforce_read_only && !structure.query_type.is_read_only() {
            return Err(DbError::InvalidData(format!(
                "Query type {} is not allowed. Only SELECT queries are permitted.",
                structure.query_type.as_str()
            )));
        }

        // Generate a cache key based on the normalized SQL
        let normalized_sql = sql.trim().to_lowercase();
        let entity_id = format!("query:{}", Self::hash_query(&normalized_sql));

        // Check cache
        if self.config.enable_caching {
            if let Some(ref store) = self.knowledge_store {
                if let Some(cached) =
                    store.get_explanation(workspace_id, &entity_id, fingerprint)?
                {
                    return Ok(QueryExplanation {
                        sql: sql.to_string(),
                        structure,
                        explanation: cached.explanation,
                        confidence: cached.confidence.unwrap_or(0.5),
                        from_cache: true,
                        fingerprint: Some(fingerprint.to_string()),
                    });
                }
            }
        }

        // Generate new explanation
        let prompt = ExplainQueryPrompt::new(sql.to_string(), context).with_verbosity(self.verbosity);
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
                    entity_type: EntityType::Table, // Using Table as generic entity type
                    entity_id: entity_id.clone(),
                    explanation: response.content.clone(),
                    evidence: Some(vec![format!("query:{}", sql)]),
                    confidence: Some(confidence),
                    fingerprint: fingerprint.to_string(),
                    created_at: Utc::now().to_rfc3339(),
                };

                store.save_explanation(workspace_id, explanation_data)?;
            }
        }

        Ok(QueryExplanation {
            sql: sql.to_string(),
            structure,
            explanation: response.content,
            confidence,
            from_cache: false,
            fingerprint: Some(fingerprint.to_string()),
        })
    }

    /// Compare two SQL queries
    ///
    /// This method analyzes the structural and semantic differences
    /// between two queries.
    ///
    /// # Arguments
    ///
    /// * `query1` - The first (original) query
    /// * `query2` - The second (modified) query
    /// * `label1` - Optional label for query1
    /// * `label2` - Optional label for query2
    pub async fn compare_queries(
        &self,
        query1: &str,
        query2: &str,
        label1: Option<String>,
        label2: Option<String>,
    ) -> Result<QueryComparison, DbError> {
        // Parse both queries
        let structure1 = self.parse_query(query1)?;
        let structure2 = self.parse_query(query2)?;

        // Compute structural diff
        let structural_diff = self.compute_structural_diff(&structure1, &structure2);

        // Generate comparison using LLM
        let prompt =
            CompareQueriesPrompt::new(query1.to_string(), query2.to_string(), label1, label2);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        let confidence = Self::extract_confidence(&response.content);

        Ok(QueryComparison {
            query1_structure: structure1,
            query2_structure: structure2,
            structural_diff,
            explanation: response.content,
            confidence,
        })
    }

    /// Get optimization suggestions for a query
    ///
    /// # Arguments
    ///
    /// * `sql` - The SQL query to optimize
    /// * `schema_context` - Optional schema context (table definitions, indexes)
    pub async fn suggest_optimizations(
        &self,
        sql: &str,
        schema_context: Option<String>,
    ) -> Result<String, DbError> {
        // Validate the query first
        let structure = self.parse_query(sql)?;

        if self.config.enforce_read_only && !structure.query_type.is_read_only() {
            return Err(DbError::InvalidData(format!(
                "Query type {} is not allowed for optimization analysis.",
                structure.query_type.as_str()
            )));
        }

        let prompt = OptimizeQueryPrompt::new(sql.to_string(), schema_context);
        let messages = prompt.render();

        let request = CompletionRequest::new(&self.config.model, messages)
            .with_temperature(self.config.temperature)
            .with_max_tokens(self.config.max_tokens);

        let response = self.provider.complete(request).await?;

        Ok(response.content)
    }

    /// Analyze a SQL statement and extract its structure
    fn analyze_statement(&self, statement: &Statement) -> Result<QueryStructure, DbError> {
        match statement {
            Statement::Query(query) => self.analyze_query(query),
            Statement::Insert(_) => Ok(QueryStructure {
                tables: vec![],
                columns: vec![],
                joins: vec![],
                has_where: false,
                has_group_by: false,
                has_order_by: false,
                has_limit: false,
                has_aggregations: false,
                has_subqueries: false,
                query_type: QueryType::Insert,
            }),
            Statement::Update { .. } => Ok(QueryStructure {
                tables: vec![],
                columns: vec![],
                joins: vec![],
                has_where: false,
                has_group_by: false,
                has_order_by: false,
                has_limit: false,
                has_aggregations: false,
                has_subqueries: false,
                query_type: QueryType::Update,
            }),
            Statement::Delete(_) => Ok(QueryStructure {
                tables: vec![],
                columns: vec![],
                joins: vec![],
                has_where: false,
                has_group_by: false,
                has_order_by: false,
                has_limit: false,
                has_aggregations: false,
                has_subqueries: false,
                query_type: QueryType::Delete,
            }),
            Statement::CreateTable(_) => Ok(QueryStructure {
                tables: vec![],
                columns: vec![],
                joins: vec![],
                has_where: false,
                has_group_by: false,
                has_order_by: false,
                has_limit: false,
                has_aggregations: false,
                has_subqueries: false,
                query_type: QueryType::CreateTable,
            }),
            Statement::AlterTable { .. } => Ok(QueryStructure {
                tables: vec![],
                columns: vec![],
                joins: vec![],
                has_where: false,
                has_group_by: false,
                has_order_by: false,
                has_limit: false,
                has_aggregations: false,
                has_subqueries: false,
                query_type: QueryType::AlterTable,
            }),
            Statement::Drop { .. } => Ok(QueryStructure {
                tables: vec![],
                columns: vec![],
                joins: vec![],
                has_where: false,
                has_group_by: false,
                has_order_by: false,
                has_limit: false,
                has_aggregations: false,
                has_subqueries: false,
                query_type: QueryType::DropTable,
            }),
            _ => Ok(QueryStructure {
                tables: vec![],
                columns: vec![],
                joins: vec![],
                has_where: false,
                has_group_by: false,
                has_order_by: false,
                has_limit: false,
                has_aggregations: false,
                has_subqueries: false,
                query_type: QueryType::Other,
            }),
        }
    }

    /// Analyze a SELECT query
    fn analyze_query(&self, query: &Query) -> Result<QueryStructure, DbError> {
        let mut tables = Vec::new();
        let mut columns = Vec::new();
        let mut joins = Vec::new();
        let mut has_where = false;
        let mut has_group_by = false;
        let mut has_aggregations = false;
        let mut has_subqueries = false;

        let has_order_by = query
            .order_by
            .as_ref()
            .map_or(false, |o| !o.exprs.is_empty());
        let has_limit = query.limit.is_some();

        if let SetExpr::Select(select) = query.body.as_ref() {
            // Extract tables from FROM clause
            for table_with_joins in &select.from {
                self.extract_tables_from_table_with_joins(
                    table_with_joins,
                    &mut tables,
                    &mut joins,
                    &mut has_subqueries,
                );
            }

            // Extract columns from SELECT clause
            for item in &select.projection {
                self.extract_columns_from_select_item(item, &mut columns, &mut has_aggregations);
            }

            // Check for WHERE clause
            has_where = select.selection.is_some();

            // Check for GROUP BY
            has_group_by = match &select.group_by {
                GroupByExpr::Expressions(exprs, _) => !exprs.is_empty(),
                GroupByExpr::All(_) => true,
            };

            // Check for subqueries in WHERE clause
            if let Some(ref selection) = select.selection {
                has_subqueries = has_subqueries || self.contains_subquery(selection);
            }
        }

        Ok(QueryStructure {
            tables,
            columns,
            joins,
            has_where,
            has_group_by,
            has_order_by,
            has_limit,
            has_aggregations,
            has_subqueries,
            query_type: QueryType::Select,
        })
    }

    /// Extract tables from a TableWithJoins structure
    fn extract_tables_from_table_with_joins(
        &self,
        table_with_joins: &TableWithJoins,
        tables: &mut Vec<String>,
        joins: &mut Vec<JoinInfo>,
        has_subqueries: &mut bool,
    ) {
        // Extract the main table
        self.extract_table_name(&table_with_joins.relation, tables, has_subqueries);

        // Extract joined tables
        for join in &table_with_joins.joins {
            let join_type = self.join_operator_to_string(&join.join_operator);
            let mut join_tables = Vec::new();
            self.extract_table_name(&join.relation, &mut join_tables, has_subqueries);

            let condition = match &join.join_operator {
                JoinOperator::Inner(constraint)
                | JoinOperator::LeftOuter(constraint)
                | JoinOperator::RightOuter(constraint)
                | JoinOperator::FullOuter(constraint) => self.extract_join_condition(constraint),
                _ => None,
            };

            for table in join_tables {
                tables.push(table.clone());
                joins.push(JoinInfo {
                    join_type: join_type.clone(),
                    table,
                    condition: condition.clone(),
                });
            }
        }
    }

    /// Extract table name from TableFactor
    fn extract_table_name(
        &self,
        factor: &TableFactor,
        tables: &mut Vec<String>,
        has_subqueries: &mut bool,
    ) {
        match factor {
            TableFactor::Table { name, .. } => {
                tables.push(self.object_name_to_string(name));
            }
            TableFactor::Derived { .. } => {
                *has_subqueries = true;
            }
            TableFactor::NestedJoin {
                table_with_joins, ..
            } => {
                let mut nested_joins = Vec::new();
                self.extract_tables_from_table_with_joins(
                    table_with_joins,
                    tables,
                    &mut nested_joins,
                    has_subqueries,
                );
            }
            _ => {}
        }
    }

    /// Convert ObjectName to string
    fn object_name_to_string(&self, name: &ObjectName) -> String {
        name.0
            .iter()
            .map(|i| i.value.clone())
            .collect::<Vec<_>>()
            .join(".")
    }

    /// Convert JoinOperator to string
    fn join_operator_to_string(&self, operator: &JoinOperator) -> String {
        match operator {
            JoinOperator::Inner(_) => "INNER JOIN".to_string(),
            JoinOperator::LeftOuter(_) => "LEFT JOIN".to_string(),
            JoinOperator::RightOuter(_) => "RIGHT JOIN".to_string(),
            JoinOperator::FullOuter(_) => "FULL OUTER JOIN".to_string(),
            JoinOperator::CrossJoin => "CROSS JOIN".to_string(),
            _ => "JOIN".to_string(),
        }
    }

    /// Extract join condition as string
    fn extract_join_condition(&self, constraint: &JoinConstraint) -> Option<String> {
        match constraint {
            JoinConstraint::On(expr) => Some(format!("{}", expr)),
            JoinConstraint::Using(cols) => {
                let cols_str = cols
                    .iter()
                    .map(|c| c.value.clone())
                    .collect::<Vec<_>>()
                    .join(", ");
                Some(format!("USING ({})", cols_str))
            }
            _ => None,
        }
    }

    /// Extract columns from SELECT item
    fn extract_columns_from_select_item(
        &self,
        item: &SelectItem,
        columns: &mut Vec<String>,
        has_aggregations: &mut bool,
    ) {
        match item {
            SelectItem::UnnamedExpr(expr) => {
                columns.push(format!("{}", expr));
                *has_aggregations = *has_aggregations || self.is_aggregate_expr(expr);
            }
            SelectItem::ExprWithAlias { expr, alias } => {
                columns.push(format!("{} AS {}", expr, alias));
                *has_aggregations = *has_aggregations || self.is_aggregate_expr(expr);
            }
            SelectItem::QualifiedWildcard(name, _) => {
                columns.push(format!("{}.*", self.object_name_to_string(name)));
            }
            SelectItem::Wildcard(_) => {
                columns.push("*".to_string());
            }
        }
    }

    /// Check if an expression contains aggregation functions
    fn is_aggregate_expr(&self, expr: &Expr) -> bool {
        match expr {
            Expr::Function(func) => {
                let name = func.name.to_string().to_uppercase();
                matches!(
                    name.as_str(),
                    "COUNT" | "SUM" | "AVG" | "MIN" | "MAX" | "GROUP_CONCAT"
                )
            }
            Expr::Nested(inner) => self.is_aggregate_expr(inner),
            Expr::BinaryOp { left, right, .. } => {
                self.is_aggregate_expr(left) || self.is_aggregate_expr(right)
            }
            _ => false,
        }
    }

    /// Check if an expression contains a subquery
    fn contains_subquery(&self, expr: &Expr) -> bool {
        match expr {
            Expr::Subquery(_) => true,
            Expr::InSubquery { .. } => true,
            Expr::Exists { .. } => true,
            Expr::Nested(inner) => self.contains_subquery(inner),
            Expr::BinaryOp { left, right, .. } => {
                self.contains_subquery(left) || self.contains_subquery(right)
            }
            Expr::UnaryOp { expr, .. } => self.contains_subquery(expr),
            _ => false,
        }
    }

    /// Compute structural diff between two queries
    fn compute_structural_diff(
        &self,
        struct1: &QueryStructure,
        struct2: &QueryStructure,
    ) -> StructuralDiff {
        let tables1: HashSet<_> = struct1.tables.iter().cloned().collect();
        let tables2: HashSet<_> = struct2.tables.iter().cloned().collect();

        let tables_added: Vec<String> = tables2.difference(&tables1).cloned().collect();
        let tables_removed: Vec<String> = tables1.difference(&tables2).cloned().collect();

        StructuralDiff {
            tables_added,
            tables_removed,
            joins_changed: struct1.joins.len() != struct2.joins.len()
                || struct1
                    .joins
                    .iter()
                    .zip(struct2.joins.iter())
                    .any(|(j1, j2)| j1.join_type != j2.join_type || j1.table != j2.table),
            where_changed: struct1.has_where != struct2.has_where,
            group_by_changed: struct1.has_group_by != struct2.has_group_by,
            order_by_changed: struct1.has_order_by != struct2.has_order_by,
        }
    }

    /// Hash a query for caching purposes
    fn hash_query(sql: &str) -> String {
        use sha2::{Digest, Sha256};
        let mut hasher = Sha256::new();
        hasher.update(sql.as_bytes());
        hex::encode(hasher.finalize())[..16].to_string()
    }

    /// Extract confidence score from LLM response
    fn extract_confidence(content: &str) -> f32 {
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

    /// Clear cached explanations for a workspace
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
    use crate::ai::provider::StreamResponse;
    use crate::ai::types::CompletionResponse;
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

    #[test]
    fn test_parse_simple_select() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let sql = "SELECT * FROM users WHERE active = 1";
        let structure = agent.parse_query(sql).unwrap();

        assert_eq!(structure.query_type, QueryType::Select);
        assert!(structure.tables.contains(&"users".to_string()));
        assert!(structure.has_where);
        assert!(!structure.has_group_by);
        assert!(!structure.has_order_by);
    }

    #[test]
    fn test_parse_select_with_join() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let sql = "SELECT u.name, o.total FROM users u INNER JOIN orders o ON u.id = o.user_id";
        let structure = agent.parse_query(sql).unwrap();

        assert_eq!(structure.query_type, QueryType::Select);
        assert!(structure.tables.contains(&"users".to_string()));
        assert!(structure.tables.contains(&"orders".to_string()));
        assert_eq!(structure.joins.len(), 1);
        assert_eq!(structure.joins[0].join_type, "INNER JOIN");
    }

    #[test]
    fn test_parse_select_with_aggregation() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let sql =
            "SELECT COUNT(*) as total, status FROM orders GROUP BY status ORDER BY total DESC";
        let structure = agent.parse_query(sql).unwrap();

        assert_eq!(structure.query_type, QueryType::Select);
        assert!(structure.has_aggregations);
        assert!(structure.has_group_by);
        assert!(structure.has_order_by);
    }

    #[test]
    fn test_parse_select_with_limit() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let sql = "SELECT * FROM users LIMIT 10";
        let structure = agent.parse_query(sql).unwrap();

        assert!(structure.has_limit);
    }

    #[test]
    fn test_parse_select_with_subquery() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let sql = "SELECT * FROM users WHERE id IN (SELECT user_id FROM orders WHERE total > 100)";
        let structure = agent.parse_query(sql).unwrap();

        assert!(structure.has_subqueries);
        assert!(structure.has_where);
    }

    #[test]
    fn test_validate_read_only_select() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let result = agent.validate_read_only("SELECT * FROM users");
        assert!(result.is_ok());
    }

    #[test]
    fn test_validate_read_only_insert() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let result = agent.validate_read_only("INSERT INTO users (name) VALUES ('test')");
        assert!(result.is_err());
    }

    #[test]
    fn test_validate_read_only_update() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let result = agent.validate_read_only("UPDATE users SET name = 'test' WHERE id = 1");
        assert!(result.is_err());
    }

    #[test]
    fn test_validate_read_only_delete() {
        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let result = agent.validate_read_only("DELETE FROM users WHERE id = 1");
        assert!(result.is_err());
    }

    #[test]
    fn test_query_type_is_read_only() {
        assert!(QueryType::Select.is_read_only());
        assert!(!QueryType::Insert.is_read_only());
        assert!(!QueryType::Update.is_read_only());
        assert!(!QueryType::Delete.is_read_only());
        assert!(!QueryType::CreateTable.is_read_only());
    }

    #[test]
    fn test_structural_diff() {
        let struct1 = QueryStructure {
            tables: vec!["users".to_string()],
            columns: vec!["*".to_string()],
            joins: vec![],
            has_where: false,
            has_group_by: false,
            has_order_by: false,
            has_limit: false,
            has_aggregations: false,
            has_subqueries: false,
            query_type: QueryType::Select,
        };

        let struct2 = QueryStructure {
            tables: vec!["users".to_string(), "orders".to_string()],
            columns: vec!["u.name".to_string(), "o.total".to_string()],
            joins: vec![JoinInfo {
                join_type: "INNER JOIN".to_string(),
                table: "orders".to_string(),
                condition: Some("u.id = o.user_id".to_string()),
            }],
            has_where: true,
            has_group_by: false,
            has_order_by: false,
            has_limit: false,
            has_aggregations: false,
            has_subqueries: false,
            query_type: QueryType::Select,
        };

        let provider = Arc::new(MockLLMProvider::new(vec![]));
        let agent = QueryExplanationAgent::new(provider);

        let diff = agent.compute_structural_diff(&struct1, &struct2);

        assert_eq!(diff.tables_added, vec!["orders".to_string()]);
        assert!(diff.tables_removed.is_empty());
        assert!(diff.joins_changed);
        assert!(diff.where_changed);
    }

    #[tokio::test]
    async fn test_explain_query() {
        let mock_response = r#"**What it does**: This query retrieves all users from the users table.

**Query structure**: Simple SELECT * with no filters.

**Business purpose**: Get a complete list of all users.

**Confidence**: High - straightforward query"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = QueryExplanationAgent::new(provider);

        let result = agent
            .explain_query(
                "SELECT * FROM users",
                None,
                "test_workspace",
                "fingerprint123",
            )
            .await
            .unwrap();

        assert!(!result.from_cache);
        assert_eq!(result.confidence, 0.9);
        assert!(result.explanation.contains("users"));
    }

    #[tokio::test]
    async fn test_compare_queries() {
        let mock_response = r#"**Structural Differences**: Query 2 adds a WHERE clause.

**Semantic Differences**: Query 2 only returns active users.

**Confidence**: High - clear differences"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = QueryExplanationAgent::new(provider);

        let result = agent
            .compare_queries(
                "SELECT * FROM users",
                "SELECT * FROM users WHERE active = 1",
                Some("Original".to_string()),
                Some("Modified".to_string()),
            )
            .await
            .unwrap();

        assert_eq!(result.confidence, 0.9);
        assert!(result.structural_diff.where_changed);
    }

    #[tokio::test]
    async fn test_suggest_optimizations() {
        let mock_response = r#"**Performance Issues**:
- Using SELECT * retrieves unnecessary columns
- LIKE with leading wildcard prevents index usage

**Missing Indexes**: Consider adding an index on the email column.

**Confidence**: High"#;

        let provider = Arc::new(MockLLMProvider::new(vec![mock_response.to_string()]));
        let agent = QueryExplanationAgent::new(provider);

        let result = agent
            .suggest_optimizations("SELECT * FROM users WHERE email LIKE '%@example.com'", None)
            .await
            .unwrap();

        assert!(result.contains("Performance"));
    }

    #[test]
    fn test_config_default() {
        let config = QueryExplanationConfig::default();

        assert_eq!(config.model, "anthropic/claude-sonnet-4.5");
        assert_eq!(config.temperature, 0.3);
        assert!(config.enable_caching);
        assert!(config.enforce_read_only);
    }

    #[test]
    fn test_hash_query() {
        let hash1 = QueryExplanationAgent::<MockLLMProvider>::hash_query("SELECT * FROM users");
        let hash2 = QueryExplanationAgent::<MockLLMProvider>::hash_query("SELECT * FROM users");
        let hash3 = QueryExplanationAgent::<MockLLMProvider>::hash_query("SELECT * FROM orders");

        assert_eq!(hash1, hash2);
        assert_ne!(hash1, hash3);
    }

    #[test]
    fn test_confidence_extraction() {
        assert_eq!(
            QueryExplanationAgent::<MockLLMProvider>::extract_confidence("High confidence result"),
            0.9
        );
        assert_eq!(
            QueryExplanationAgent::<MockLLMProvider>::extract_confidence("Medium confidence"),
            0.6
        );
        assert_eq!(
            QueryExplanationAgent::<MockLLMProvider>::extract_confidence("Low confidence"),
            0.3
        );
        assert_eq!(
            QueryExplanationAgent::<MockLLMProvider>::extract_confidence("No confidence mentioned"),
            0.5
        );
    }
}
