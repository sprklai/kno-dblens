//! MongoDB database provider implementation.
//!
//! This module provides a `DatabaseProvider` implementation for MongoDB,
//! supporting document-based database operations, schema inference, and
//! relationship detection.
//!
//! # Architecture
//!
//! The MongoDB provider uses:
//!
//! - `mongodb` crate for database connectivity
//! - Schema inference to understand document structures
//! - Relationship detection for manual references and embedded documents
//! - Field analysis for understanding field patterns
//!
//! # Connection Methods
//!
//! Supports connection via:
//!
//! - Direct TCP connection
//! - SSH tunnel (using existing `SshTunnelResolver`)
//! - Connection string URI

use async_trait::async_trait;
use mongodb::{options::ClientOptions, Client};
use std::collections::HashSet;

use crate::database::config::ConnectionConfig;
use crate::database::error::DbError;
use crate::database::metadata::*;
use crate::database::methods::{ConnectionEndpoint, DatabaseTarget, ResolvedConnection};
use crate::database::mongodb_config::MongoDBConfig;
use crate::database::provider::{
    CollectionData, ContainerData, DatabaseProvider, DbResult, TableData,
};

use crate::database::mongodb::relationship_detector::RelationshipDetector;
use crate::database::mongodb::schema_inference::SchemaInferencer;

/// MongoDB database provider.
///
/// Implements the `DatabaseProvider` trait for MongoDB databases,
/// providing schema introspection and data querying capabilities.
pub struct MongoDBProvider {
    /// MongoDB client
    client: Option<Client>,
    /// Current database handle
    database: Option<mongodb::Database>,
    /// Connection configuration
    config: Option<MongoDBConfig>,
    /// Whether the connection is in read-only mode
    read_only: bool,
    /// Resolved endpoint host (for display purposes)
    endpoint_host: Option<String>,
    /// Resolved endpoint port (for display purposes)
    endpoint_port: Option<u16>,
}

impl MongoDBProvider {
    /// Create a new MongoDB provider.
    pub fn new() -> Self {
        Self {
            client: None,
            database: None,
            config: None,
            read_only: true, // Default to read-only for safety
            endpoint_host: None,
            endpoint_port: None,
        }
    }

    /// Get the current database handle, if connected.
    pub fn database(&self) -> Option<&mongodb::Database> {
        self.database.as_ref()
    }

    /// Get the MongoDB client, if connected.
    pub fn client(&self) -> Option<&Client> {
        self.client.as_ref()
    }

    /// Build a MongoDB connection URI from configuration and resolved endpoint.
    fn build_connection_uri(config: &MongoDBConfig, host: &str, port: u16) -> String {
        config.build_uri(host, port)
    }

    /// Internal connection helper that takes already extracted host/port.
    async fn connect_internal(
        &mut self,
        host: String,
        port: u16,
        database_name: &str,
        config_uri: Option<String>,
    ) -> DbResult<()> {
        // Build connection URI
        let uri = if let Some(uri) = config_uri {
            uri
        } else if let Some(config) = &self.config {
            Self::build_connection_uri(config, &host, port)
        } else {
            format!("mongodb://{}:{}/{}", host, port, database_name)
        };

        // Parse client options
        let mut options = ClientOptions::parse(&uri)
            .await
            .map_err(|e| DbError::Provider(format!("Failed to parse connection options: {}", e)))?;

        // Set application name
        options.app_name = Some("Kno".to_string());

        // Create client
        let client = Client::with_options(options)
            .map_err(|e| DbError::Provider(format!("Failed to create MongoDB client: {}", e)))?;

        // Get database handle
        let database = client.database(database_name);

        // Test connection by listing collections
        database
            .list_collection_names()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to connect to database: {}", e)))?;

        self.endpoint_host = Some(host);
        self.endpoint_port = Some(port);
        self.client = Some(client);
        self.database = Some(database);

        log::info!("Connected to MongoDB database: {}", database_name);

        Ok(())
    }

    /// Infer schema for a collection by sampling documents.
    async fn infer_collection_schema(
        &self,
        collection_name: &str,
        sample_size: usize,
    ) -> DbResult<(SchemaInference, Vec<FieldMetadata>)> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;
        let collection = db.collection::<bson::Document>(collection_name);

        let mut inferencer = SchemaInferencer::new(collection_name);

        // Sample documents using aggregation with $sample
        use mongodb::bson::doc;
        let pipeline = vec![doc! { "$sample": { "size": sample_size as i64 } }];

        let mut cursor = collection
            .aggregate(pipeline)
            .await
            .map_err(|e| DbError::Provider(format!("Failed to sample documents: {}", e)))?;

        use futures::StreamExt;
        while let Some(result) = cursor.next().await {
            match result {
                Ok(doc) => inferencer.analyze_document(&doc),
                Err(e) => {
                    log::warn!("Error reading document during schema inference: {}", e);
                }
            }
        }

        let schema = inferencer.build_schema();
        let fields = inferencer.build_field_metadata();

        Ok((schema, fields))
    }

    /// Detect relationships for a collection.
    async fn detect_collection_relationships(
        &self,
        collection_name: &str,
        sample_size: usize,
    ) -> DbResult<Vec<DocumentRelationshipMetadata>> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;
        let collection = db.collection::<bson::Document>(collection_name);

        // Get all collection names for reference detection (excluding system collections)
        let collection_names: Vec<String> = db
            .list_collection_names()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to list collections: {}", e)))?
            .into_iter()
            .filter(|name| !name.starts_with("system."))
            .collect();

        let mut detector = RelationshipDetector::new();
        detector.set_known_collections(collection_names);

        // Sample documents
        use mongodb::bson::doc;
        let pipeline = vec![doc! { "$sample": { "size": sample_size as i64 } }];

        let mut cursor = collection
            .aggregate(pipeline)
            .await
            .map_err(|e| DbError::Provider(format!("Failed to sample documents: {}", e)))?;

        use futures::StreamExt;
        while let Some(result) = cursor.next().await {
            if let Ok(doc) = result {
                detector.analyze_document(collection_name, &doc);
            }
        }

        Ok(detector.build_relationships(collection_name))
    }

    /// Get a sample document from a collection.
    async fn get_sample_document(
        &self,
        collection_name: &str,
    ) -> DbResult<Option<serde_json::Value>> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;
        let collection = db.collection::<bson::Document>(collection_name);

        use mongodb::bson::doc;
        let pipeline = vec![doc! { "$sample": { "size": 1_i64 } }];

        let mut cursor = collection
            .aggregate(pipeline)
            .await
            .map_err(|e| DbError::Provider(format!("Failed to sample document: {}", e)))?;

        use futures::StreamExt;
        if let Some(result) = cursor.next().await {
            match result {
                Ok(doc) => Ok(Some(bson_doc_to_json(&doc))),
                Err(_) => Ok(None),
            }
        } else {
            Ok(None)
        }
    }
}

impl Default for MongoDBProvider {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl DatabaseProvider for MongoDBProvider {
    // ========================================================================
    // Connection Lifecycle
    // ========================================================================

    async fn connect(&mut self, config: ConnectionConfig) -> DbResult<()> {
        let mongo_config = match config {
            ConnectionConfig::MongoDB(ref c) => c.clone(),
            _ => {
                return Err(DbError::Provider(
                    "Invalid config type for MongoDB provider".to_string(),
                ))
            }
        };

        // Store config for later use
        self.config = Some(mongo_config.clone());

        self.connect_internal(
            mongo_config.host.clone(),
            mongo_config.port,
            &mongo_config.database,
            None,
        )
        .await
    }

    async fn connect_resolved(
        &mut self,
        target: DatabaseTarget,
        connection: ResolvedConnection,
    ) -> DbResult<()> {
        // Extract host and port from the resolved endpoint IMMEDIATELY
        // before any await points, so we drop the ResolvedConnection
        // (which contains a non-Sync closure)
        let (host, port) = match &connection.endpoint {
            ConnectionEndpoint::Tcp { host, port } => (host.clone(), *port),
            ConnectionEndpoint::File { .. } => {
                return Err(DbError::Provider(
                    "MongoDB does not support file-based connections".to_string(),
                ));
            }
        };

        // Drop the connection (with its cleanup callback) before any awaits
        // The caller is responsible for managing the cleanup callback
        drop(connection);

        // Now we can safely await
        self.connect_internal(host, port, &target.database, None)
            .await
    }

    async fn disconnect(&mut self) -> DbResult<()> {
        self.client = None;
        self.database = None;
        self.config = None;
        self.endpoint_host = None;
        self.endpoint_port = None;

        log::info!("Disconnected from MongoDB");

        Ok(())
    }

    async fn test_connection(&self) -> DbResult<bool> {
        if let Some(db) = &self.database {
            match db.list_collection_names().await {
                Ok(_) => Ok(true),
                Err(_) => Ok(false),
            }
        } else {
            Ok(false)
        }
    }

    async fn is_read_only(&self) -> DbResult<bool> {
        Ok(self.read_only)
    }

    // ========================================================================
    // Schema Introspection (Relational API - provide defaults for compatibility)
    // ========================================================================

    async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
        // For MongoDB, we return collections as "tables" for compatibility
        let containers = self.get_containers().await?;

        containers
            .into_iter()
            .map(|c| match c {
                ContainerMetadata::Table(t) => Ok(t),
                ContainerMetadata::Collection(col) => {
                    // Convert collection to table-like structure
                    Ok(TableMetadata {
                        name: col.name,
                        schema: None,
                        table_type: TableType::Table,
                        row_count: col.estimated_document_count,
                        comment: col.comment,
                    })
                }
            })
            .collect()
    }

    async fn get_columns(&self, table: &str) -> DbResult<Vec<ColumnMetadata>> {
        // For MongoDB, we infer schema and return fields as "columns"
        let structure = self.get_container_structure(table).await?;

        match structure {
            ContainerStructure::Relational { columns, .. } => Ok(columns),
            ContainerStructure::Document { fields, .. } => {
                // Convert fields to columns
                fields
                    .into_iter()
                    .enumerate()
                    .map(|(idx, f)| {
                        let data_type = f
                            .data_types
                            .first()
                            .map(|t| format!("{}", t))
                            .unwrap_or_else(|| "unknown".to_string());

                        Ok(ColumnMetadata {
                            name: f.name.clone(),
                            table_name: table.to_string(),
                            data_type,
                            is_nullable: f.presence_percentage < 100.0,
                            default_value: None,
                            is_primary_key: f.name == "_id",
                            comment: None,
                            ordinal_position: idx as i32,
                        })
                    })
                    .collect()
            }
        }
    }

    async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
        // MongoDB doesn't have formal constraints like relational databases
        Ok(Vec::new())
    }

    async fn get_indexes(&self, table: &str) -> DbResult<Vec<IndexMetadata>> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;
        let collection = db.collection::<bson::Document>(table);

        let cursor = collection
            .list_indexes()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to list indexes: {}", e)))?;

        use futures::StreamExt;
        let indexes: Vec<_> = cursor.collect().await;

        let mut result = Vec::new();

        for idx_result in indexes {
            if let Ok(idx) = idx_result {
                let key_doc = idx.keys;
                let columns: Vec<String> = key_doc.keys().map(|k| k.to_string()).collect();

                let is_unique = idx.options.as_ref().and_then(|o| o.unique).unwrap_or(false);
                let name = idx
                    .options
                    .as_ref()
                    .and_then(|o| o.name.clone())
                    .unwrap_or_else(|| "unknown".to_string());

                let is_primary = name == "_id_";

                result.push(IndexMetadata {
                    name,
                    table_name: table.to_string(),
                    columns,
                    is_unique,
                    is_primary,
                });
            }
        }

        Ok(result)
    }

    async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
        // MongoDB doesn't have formal foreign key relationships
        // Use get_document_relationships() for detected relationships
        Ok(Vec::new())
    }

    // ========================================================================
    // Statistics
    // ========================================================================

    async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;
        let collection = db.collection::<bson::Document>(table);

        let count = collection
            .estimated_document_count()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to count documents: {}", e)))?;

        Ok(TableStats {
            table_name: table.to_string(),
            row_count: count as i64,
            size_bytes: None, // Would need to run collStats command
            last_modified: None,
        })
    }

    async fn get_column_stats(&self, table: &str, column: &str) -> DbResult<ColumnStats> {
        // MongoDB doesn't track column-level statistics like relational databases
        Ok(ColumnStats {
            table_name: table.to_string(),
            column_name: column.to_string(),
            null_count: 0,
            distinct_count: None,
            min_value: None,
            max_value: None,
        })
    }

    // ========================================================================
    // Provider Metadata
    // ========================================================================

    fn provider_type(&self) -> DatabaseType {
        DatabaseType::MongoDB
    }

    fn provider_paradigm(&self) -> DatabaseParadigm {
        DatabaseParadigm::Document
    }

    async fn version(&self) -> DbResult<String> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;

        use mongodb::bson::doc;
        let result = db
            .run_command(doc! { "buildInfo": 1 })
            .await
            .map_err(|e| DbError::Provider(format!("Failed to get server info: {}", e)))?;

        let version = result
            .get_str("version")
            .map(|s| s.to_string())
            .unwrap_or_else(|_| "unknown".to_string());

        Ok(format!("MongoDB {}", version))
    }

    // ========================================================================
    // Unified Container API (Document-specific implementations)
    // ========================================================================

    async fn get_containers(&self) -> DbResult<Vec<ContainerMetadata>> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;

        let cursor = db
            .list_collections()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to list collections: {}", e)))?;

        use futures::StreamExt;
        let specs: Vec<_> = cursor.collect().await;

        let mut containers = Vec::new();

        for spec_result in specs {
            if let Ok(spec) = spec_result {
                let name = spec.name.clone();

                // Skip system collections (e.g., system.views, system.buckets)
                // These require elevated privileges and are not user data
                if name.starts_with("system.") {
                    continue;
                }

                // Determine collection type
                let is_view = matches!(
                    spec.collection_type,
                    mongodb::results::CollectionType::View
                );
                let is_capped = spec.options.capped.unwrap_or(false);

                let collection_type = if is_view {
                    CollectionType::View
                } else if is_capped {
                    CollectionType::Capped
                } else {
                    CollectionType::Collection
                };

                // Get document count
                let collection = db.collection::<bson::Document>(&name);
                let doc_count = collection.estimated_document_count().await.ok();

                containers.push(ContainerMetadata::Collection(CollectionMetadata {
                    name,
                    database: db.name().to_string(),
                    collection_type,
                    estimated_document_count: doc_count.map(|c| c as i64),
                    size_bytes: None,
                    avg_document_size: None,
                    is_capped,
                    capped_max_size: spec.options.size.map(|s| s as i64),
                    capped_max_documents: spec.options.max.map(|m| m as i64),
                    validation_rules: None,
                    comment: None,
                }));
            }
        }

        Ok(containers)
    }

    async fn get_container_structure(&self, container: &str) -> DbResult<ContainerStructure> {
        // Infer schema from sampled documents
        let (schema, mut fields) = self.infer_collection_schema(container, 100).await?;

        // Get index information for is_indexed field
        let indexes = self.get_indexes(container).await.unwrap_or_default();
        let indexed_fields: HashSet<_> = indexes
            .iter()
            .flat_map(|idx| idx.columns.iter().cloned())
            .collect();

        // Update field metadata with index info
        for field in &mut fields {
            field.is_indexed = indexed_fields.contains(&field.name);
            if field.is_indexed {
                // Find which indexes contain this field
                for idx in &indexes {
                    if idx.columns.contains(&field.name) {
                        let index_type = if idx.is_unique {
                            "unique".to_string()
                        } else {
                            "btree".to_string()
                        };
                        if !field.index_types.contains(&index_type) {
                            field.index_types.push(index_type);
                        }
                    }
                }
            }
        }

        // Get a sample document for display
        let sample_document = self.get_sample_document(container).await?;

        Ok(ContainerStructure::Document {
            fields,
            sample_document,
            schema_inference: schema,
        })
    }

    async fn get_document_relationships(&self) -> DbResult<Vec<DocumentRelationshipMetadata>> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;

        let collection_names: Vec<String> = db
            .list_collection_names()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to list collections: {}", e)))?;

        let mut all_relationships = Vec::new();

        for col_name in collection_names {
            // Skip system collections (e.g., system.views, system.buckets)
            if col_name.starts_with("system.") {
                continue;
            }

            let relationships = self
                .detect_collection_relationships(&col_name, 50)
                .await?;
            all_relationships.extend(relationships);
        }

        Ok(all_relationships)
    }

    // ========================================================================
    // Data Query
    // ========================================================================

    async fn query_table(&self, table: &str, limit: usize, offset: usize) -> DbResult<TableData> {
        let container_data = self.query_container(table, limit, offset).await?;

        match container_data {
            ContainerData::Table(table_data) => Ok(table_data),
            ContainerData::Collection(col_data) => {
                // Convert collection data to table format
                let columns = col_data.field_names;
                let rows: Vec<Vec<serde_json::Value>> = col_data
                    .documents
                    .into_iter()
                    .map(|doc| {
                        columns
                            .iter()
                            .map(|col| doc.get(col).cloned().unwrap_or(serde_json::Value::Null))
                            .collect()
                    })
                    .collect();

                Ok(TableData {
                    columns,
                    rows,
                    total_count: col_data.total_count,
                })
            }
        }
    }

    async fn query_container(
        &self,
        container: &str,
        limit: usize,
        offset: usize,
    ) -> DbResult<ContainerData> {
        let db = self.database.as_ref().ok_or(DbError::NotConnected)?;
        let collection = db.collection::<bson::Document>(container);

        // Get total count
        let total_count = collection
            .estimated_document_count()
            .await
            .map_err(|e| DbError::Provider(format!("Failed to count documents: {}", e)))?
            as usize;

        // Query with skip and limit
        use mongodb::options::FindOptions;
        let options = FindOptions::builder()
            .skip(offset as u64)
            .limit(limit as i64)
            .build();

        let mut cursor = collection
            .find(bson::doc! {})
            .with_options(options)
            .await
            .map_err(|e| DbError::Provider(format!("Failed to query documents: {}", e)))?;

        let mut documents = Vec::new();
        let mut field_names: HashSet<String> = HashSet::new();

        use futures::StreamExt;
        while let Some(result) = cursor.next().await {
            match result {
                Ok(doc) => {
                    // Collect field names
                    for key in doc.keys() {
                        field_names.insert(key.clone());
                    }

                    // Convert BSON document to JSON
                    let json_doc = bson_doc_to_json(&doc);
                    documents.push(json_doc);
                }
                Err(e) => {
                    log::warn!("Error reading document: {}", e);
                }
            }
        }

        let mut field_names: Vec<String> = field_names.into_iter().collect();
        field_names.sort();

        // Ensure _id is first if present
        if let Some(pos) = field_names.iter().position(|f| f == "_id") {
            field_names.remove(pos);
            field_names.insert(0, "_id".to_string());
        }

        Ok(ContainerData::Collection(CollectionData {
            documents,
            total_count,
            field_names,
        }))
    }
}

/// Convert a BSON document to a JSON value.
fn bson_doc_to_json(doc: &bson::Document) -> serde_json::Value {
    // Use bson's built-in conversion
    let bson_value = bson::Bson::Document(doc.clone());
    bson_value.into_relaxed_extjson()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_provider_creation() {
        let provider = MongoDBProvider::new();
        assert!(provider.client.is_none());
        assert!(provider.database.is_none());
        assert!(provider.read_only);
    }

    #[test]
    fn test_provider_type() {
        let provider = MongoDBProvider::new();
        assert_eq!(provider.provider_type(), DatabaseType::MongoDB);
        assert_eq!(provider.provider_paradigm(), DatabaseParadigm::Document);
    }

    #[test]
    fn test_build_connection_uri() {
        let config = MongoDBConfig::new("localhost", "testdb")
            .with_credentials("user", "pass")
            .with_tls(true);

        let uri = MongoDBProvider::build_connection_uri(&config, "127.0.0.1", 27018);

        assert!(uri.starts_with("mongodb://user:pass@127.0.0.1:27018/testdb"));
        assert!(uri.contains("tls=true"));
    }

    #[tokio::test]
    async fn test_not_connected() {
        let provider = MongoDBProvider::new();

        let result = provider.test_connection().await;
        assert_eq!(result.unwrap(), false);

        let result = provider.get_tables().await;
        assert!(result.is_err());
    }
}
