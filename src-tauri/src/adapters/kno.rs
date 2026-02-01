//! Kno-specific application adapter for the skill system.
//!
//! This adapter provides database-specific context and tools
//! to the skill engine.

use async_trait::async_trait;
use serde_json::json;
use std::sync::Arc;

use crate::adapters::traits::{
    AdapterError, ApplicationAdapter, ContextBag, ContextType, ToolCall, ToolDefinition,
    ToolResult,
};
use crate::database::connection_manager::ConnectionManager;
use crate::database::provider::DatabaseProvider;
use crate::skills::types::SkillOutput;

/// Kno database adapter for the skill system.
///
/// Provides database schema, query, and metadata context to skills,
/// along with tools for executing queries and introspection.
pub struct KnoAdapter {
    /// The connection manager for accessing database providers
    #[allow(dead_code)]
    connection_manager: Arc<ConnectionManager>,

    /// Current workspace ID
    workspace_id: String,

    /// Cached provider reference
    provider: Option<Arc<dyn DatabaseProvider>>,

    /// Database type string (e.g., "postgresql", "mysql", "sqlite")
    database_type: Option<String>,

    /// Optional current query being analyzed
    current_query: Option<String>,

    /// Optional current table being analyzed
    current_table: Option<String>,

    /// Optional current collection being analyzed (MongoDB)
    current_collection: Option<String>,
}

impl KnoAdapter {
    /// Create a new Kno adapter for the given workspace.
    pub fn new(connection_manager: Arc<ConnectionManager>, workspace_id: String) -> Self {
        Self {
            connection_manager,
            workspace_id,
            provider: None,
            database_type: None,
            current_query: None,
            current_table: None,
            current_collection: None,
        }
    }

    /// Set the database provider (called after connection is established).
    pub fn with_provider(mut self, provider: Arc<dyn DatabaseProvider>) -> Self {
        self.provider = Some(provider);
        self
    }

    /// Set the database type.
    pub fn with_database_type(mut self, db_type: impl Into<String>) -> Self {
        self.database_type = Some(db_type.into());
        self
    }

    /// Set the current query context.
    pub fn with_query(mut self, query: impl Into<String>) -> Self {
        self.current_query = Some(query.into());
        self
    }

    /// Set the current table context.
    pub fn with_table(mut self, table: impl Into<String>) -> Self {
        self.current_table = Some(table.into());
        self
    }

    /// Set the current collection context (MongoDB).
    pub fn with_collection(mut self, collection: impl Into<String>) -> Self {
        self.current_collection = Some(collection.into());
        self
    }

    /// Get the provider or return an error.
    fn get_provider(&self) -> Result<&Arc<dyn DatabaseProvider>, AdapterError> {
        self.provider.as_ref().ok_or(AdapterError::NotConnected)
    }

    /// Build schema context as JSON.
    async fn build_schema_context(&self) -> Result<serde_json::Value, AdapterError> {
        let provider = self.get_provider()?;

        let tables = provider
            .get_tables()
            .await
            .map_err(|e| AdapterError::DatabaseError(e.to_string()))?;

        let relationships = provider
            .get_relationships()
            .await
            .map_err(|e| AdapterError::DatabaseError(e.to_string()))?;

        Ok(json!({
            "tables": tables,
            "relationships": relationships,
            "table_count": tables.len(),
            "relationship_count": relationships.len(),
        }))
    }

    /// Build table context as JSON.
    async fn build_table_context(&self, table_name: &str) -> Result<serde_json::Value, AdapterError> {
        let provider = self.get_provider()?;

        let columns = provider
            .get_columns(table_name)
            .await
            .map_err(|e| AdapterError::DatabaseError(e.to_string()))?;

        let indexes = provider
            .get_indexes(table_name)
            .await
            .map_err(|e| AdapterError::DatabaseError(e.to_string()))?;

        let relationships = provider
            .get_relationships()
            .await
            .map_err(|e| AdapterError::DatabaseError(e.to_string()))?;

        // Filter relationships for this table
        let table_relationships: Vec<_> = relationships
            .into_iter()
            .filter(|r| r.from_table == table_name || r.to_table == table_name)
            .collect();

        Ok(json!({
            "table_name": table_name,
            "columns": columns,
            "indexes": indexes,
            "relationships": table_relationships,
            "column_count": columns.len(),
        }))
    }

    /// Execute a query tool call.
    /// Note: For now returns a message that direct query execution is not yet supported.
    /// In the future, this could use a raw SQL execution method.
    async fn execute_query(&self, _params: &serde_json::Value) -> Result<ToolResult, AdapterError> {
        // Direct query execution is not yet implemented in the provider trait
        // Return an informative message
        Ok(ToolResult::failure(
            "Direct query execution is not yet supported. Use the schema introspection tools instead."
        ))
    }

    /// Execute a query explanation tool call.
    /// Note: Query explanation is not yet implemented in the provider trait.
    async fn explain_query(&self, _params: &serde_json::Value) -> Result<ToolResult, AdapterError> {
        // Query explanation is not yet implemented in the provider trait
        Ok(ToolResult::failure(
            "Query explanation is not yet supported. Describe the query and I'll analyze it based on schema information."
        ))
    }

    /// Get sample data from a table.
    async fn get_sample_data(&self, params: &serde_json::Value) -> Result<ToolResult, AdapterError> {
        let provider = self.get_provider()?;

        let table = params
            .get("table")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AdapterError::ToolExecutionFailed("Missing 'table' parameter".into()))?;

        let limit = params
            .get("limit")
            .and_then(|v| v.as_u64())
            .unwrap_or(10) as usize;

        let result = provider
            .query_container(table, limit, 0)
            .await
            .map_err(|e| AdapterError::ToolExecutionFailed(e.to_string()))?;

        Ok(ToolResult::success_raw(serde_json::to_value(result)?))
    }

    /// Get table statistics.
    async fn get_table_stats(&self, params: &serde_json::Value) -> Result<ToolResult, AdapterError> {
        let provider = self.get_provider()?;

        let table = params
            .get("table")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AdapterError::ToolExecutionFailed("Missing 'table' parameter".into()))?;

        let stats = provider
            .get_table_stats(table)
            .await
            .map_err(|e| AdapterError::ToolExecutionFailed(e.to_string()))?;

        Ok(ToolResult::success_raw(serde_json::to_value(stats)?))
    }

    /// Introspect full schema.
    async fn introspect_schema(&self) -> Result<ToolResult, AdapterError> {
        let schema = self.build_schema_context().await?;
        Ok(ToolResult::success_raw(schema))
    }

    /// Parse a SQL query and return its structure.
    async fn parse_query(&self, params: &serde_json::Value) -> Result<ToolResult, AdapterError> {
        use sqlparser::dialect::GenericDialect;
        use sqlparser::parser::Parser;

        let query = params
            .get("query")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AdapterError::ToolExecutionFailed("Missing 'query' parameter".into()))?;

        let dialect = GenericDialect {};
        match Parser::parse_sql(&dialect, query) {
            Ok(statements) => {
                let parsed: Vec<serde_json::Value> = statements
                    .iter()
                    .map(|stmt| {
                        json!({
                            "statement_type": format!("{:?}", stmt).split('(').next().unwrap_or("Unknown"),
                            "sql": stmt.to_string(),
                            "formatted": format!("{:#?}", stmt),
                        })
                    })
                    .collect();

                Ok(ToolResult::success_raw(json!({
                    "valid": true,
                    "statement_count": statements.len(),
                    "statements": parsed,
                })))
            }
            Err(e) => Ok(ToolResult::success_raw(json!({
                "valid": false,
                "error": e.to_string(),
            }))),
        }
    }

    /// Build collection context for MongoDB.
    async fn build_collection_context(
        &self,
        collection_name: &str,
    ) -> Result<serde_json::Value, AdapterError> {
        let provider = self.get_provider()?;

        // Get columns/fields from the collection
        let fields = provider
            .get_columns(collection_name)
            .await
            .map_err(|e| AdapterError::DatabaseError(e.to_string()))?;

        // Get sample documents
        let samples = provider
            .query_container(collection_name, 5, 0)
            .await
            .map_err(|e| AdapterError::DatabaseError(e.to_string()))?;

        Ok(json!({
            "collection_name": collection_name,
            "fields": fields,
            "field_count": fields.len(),
            "sample_documents": samples,
        }))
    }

    /// Get collection info tool (MongoDB).
    async fn get_collection_info(
        &self,
        params: &serde_json::Value,
    ) -> Result<ToolResult, AdapterError> {
        let collection = params
            .get("collection")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                AdapterError::ToolExecutionFailed("Missing 'collection' parameter".into())
            })?;

        let info = self.build_collection_context(collection).await?;
        Ok(ToolResult::success_raw(info))
    }

    /// Get sample documents from a collection (MongoDB).
    async fn get_sample_documents(
        &self,
        params: &serde_json::Value,
    ) -> Result<ToolResult, AdapterError> {
        let provider = self.get_provider()?;

        let collection = params
            .get("collection")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                AdapterError::ToolExecutionFailed("Missing 'collection' parameter".into())
            })?;

        let limit = params.get("limit").and_then(|v| v.as_u64()).unwrap_or(10) as usize;

        let result = provider
            .query_container(collection, limit, 0)
            .await
            .map_err(|e| AdapterError::ToolExecutionFailed(e.to_string()))?;

        Ok(ToolResult::success_raw(serde_json::to_value(result)?))
    }
}

#[async_trait]
impl ApplicationAdapter for KnoAdapter {
    fn app_id(&self) -> &str {
        "kno-database"
    }

    fn available_context(&self) -> Vec<ContextType> {
        vec![
            ContextType::new("database_type", "Database engine type (postgresql, mysql, sqlite, mongodb)", "string"),
            ContextType::new("schema", "Full database schema metadata", "object"),
            ContextType::new("query", "SQL query being analyzed", "string"),
            ContextType::new("table", "Current table metadata", "object"),
            ContextType::new("column", "Current column metadata", "object"),
            ContextType::new("collection", "MongoDB collection metadata", "object"),
            ContextType::new("workspace_id", "Current workspace identifier", "string"),
        ]
    }

    fn available_tools(&self) -> Vec<ToolDefinition> {
        vec![
            ToolDefinition::new("introspect_schema", "Get full database schema metadata including tables, columns, and relationships"),

            ToolDefinition::new("execute_query", "Execute a SQL query and return results")
                .with_parameters(json!({
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "SQL query to execute"},
                        "limit": {"type": "integer", "description": "Maximum rows to return", "default": 100}
                    },
                    "required": ["query"]
                }))
                .with_side_effects(),

            ToolDefinition::new("explain_query", "Get the execution plan for a SQL query")
                .with_parameters(json!({
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "SQL query to explain"}
                    },
                    "required": ["query"]
                })),

            ToolDefinition::new("get_sample_data", "Fetch sample rows from a table")
                .with_parameters(json!({
                    "type": "object",
                    "properties": {
                        "table": {"type": "string", "description": "Table name"},
                        "limit": {"type": "integer", "description": "Number of rows", "default": 10}
                    },
                    "required": ["table"]
                })),

            ToolDefinition::new("get_table_stats", "Get statistics for a table (row count, size, etc.)")
                .with_parameters(json!({
                    "type": "object",
                    "properties": {
                        "table": {"type": "string", "description": "Table name"}
                    },
                    "required": ["table"]
                })),

            ToolDefinition::new("parse_query", "Parse a SQL query and return its structure")
                .with_parameters(json!({
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "SQL query to parse"}
                    },
                    "required": ["query"]
                })),

            ToolDefinition::new("get_collection_info", "Get MongoDB collection metadata and field information")
                .with_parameters(json!({
                    "type": "object",
                    "properties": {
                        "collection": {"type": "string", "description": "Collection name"}
                    },
                    "required": ["collection"]
                })),

            ToolDefinition::new("get_sample_documents", "Fetch sample documents from a MongoDB collection")
                .with_parameters(json!({
                    "type": "object",
                    "properties": {
                        "collection": {"type": "string", "description": "Collection name"},
                        "limit": {"type": "integer", "description": "Number of documents", "default": 10}
                    },
                    "required": ["collection"]
                })),
        ]
    }

    async fn get_context(&self, keys: &[&str]) -> Result<ContextBag, AdapterError> {
        let mut bag = ContextBag::new();

        for key in keys {
            match *key {
                "database_type" => {
                    if let Some(ref db_type) = self.database_type {
                        bag.insert("database_type", db_type)?;
                    }
                }
                "schema" => {
                    let schema = self.build_schema_context().await?;
                    bag.values.insert("schema".into(), schema);
                }
                "query" => {
                    if let Some(ref query) = self.current_query {
                        bag.insert("query", query)?;
                    }
                }
                "table" => {
                    if let Some(ref table_name) = self.current_table {
                        let table_ctx = self.build_table_context(table_name).await?;
                        bag.values.insert("table".into(), table_ctx);
                    }
                }
                "workspace_id" => {
                    bag.insert("workspace_id", &self.workspace_id)?;
                }
                "collection" => {
                    if let Some(ref collection_name) = self.current_collection {
                        let collection_ctx = self.build_collection_context(collection_name).await?;
                        bag.values.insert("collection".into(), collection_ctx);
                    }
                }
                _ => {
                    // Unknown context key - skip silently
                    tracing::debug!("Unknown context key requested: {}", key);
                }
            }
        }

        Ok(bag)
    }

    async fn execute_tool(&self, call: ToolCall) -> Result<ToolResult, AdapterError> {
        match call.tool_name.as_str() {
            "introspect_schema" => self.introspect_schema().await,
            "execute_query" => self.execute_query(&call.parameters).await,
            "explain_query" => self.explain_query(&call.parameters).await,
            "get_sample_data" => self.get_sample_data(&call.parameters).await,
            "get_table_stats" => self.get_table_stats(&call.parameters).await,
            "parse_query" => self.parse_query(&call.parameters).await,
            "get_collection_info" => self.get_collection_info(&call.parameters).await,
            "get_sample_documents" => self.get_sample_documents(&call.parameters).await,
            _ => Err(AdapterError::ToolNotFound(call.tool_name)),
        }
    }

    fn map_output(&self, output: SkillOutput) -> Result<serde_json::Value, AdapterError> {
        // For Kno, we keep the skill output structure
        // but could transform it for frontend consumption here
        Ok(serde_json::to_value(output)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_adapter_creation() {
        let manager = Arc::new(ConnectionManager::new());
        let adapter = KnoAdapter::new(manager, "test-workspace".into());

        assert_eq!(adapter.app_id(), "kno-database");
        assert!(!adapter.available_context().is_empty());
        assert!(!adapter.available_tools().is_empty());
    }

    #[test]
    fn test_builder_pattern() {
        let manager = Arc::new(ConnectionManager::new());
        let adapter = KnoAdapter::new(manager, "test-workspace".into())
            .with_database_type("postgresql")
            .with_query("SELECT * FROM users")
            .with_table("users")
            .with_collection("documents");

        assert_eq!(adapter.database_type, Some("postgresql".into()));
        assert_eq!(adapter.current_query, Some("SELECT * FROM users".into()));
        assert_eq!(adapter.current_table, Some("users".into()));
        assert_eq!(adapter.current_collection, Some("documents".into()));
    }

    #[test]
    fn test_available_tools_count() {
        let manager = Arc::new(ConnectionManager::new());
        let adapter = KnoAdapter::new(manager, "test-workspace".into());

        // Should have 8 tools now
        let tools = adapter.available_tools();
        assert_eq!(tools.len(), 8);
    }
}
