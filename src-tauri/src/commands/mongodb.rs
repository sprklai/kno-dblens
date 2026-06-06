//! MongoDB-specific Tauri commands.
//!
//! This module provides commands for MongoDB operations including:
//!
//! - Connection string parsing and validation
//! - Collection details and schema inference
//! - Document relationship analysis

use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::database::connection_manager::ConnectionManager;
use crate::database::config::ConnectionConfig;
use crate::database::metadata::{
    CollectionMetadata, ContainerMetadata, ContainerStructure,
    DocumentRelationshipMetadata, FieldMetadata, IndexMetadata, SchemaInference,
};
use crate::database::mongodb_config::{MongoAuthMechanism, MongoDBConfig};
use crate::database::provider::{CollectionData, ContainerData, DatabaseProvider};
use crate::database::DbPool;
use crate::services::workspace::WorkspaceManager;

/// Result of parsing a MongoDB connection string.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedConnectionString {
    /// Whether the connection string is valid
    pub valid: bool,
    /// The host address (if parseable)
    pub host: Option<String>,
    /// The port number
    pub port: Option<u16>,
    /// The database name
    pub database: Option<String>,
    /// The username (if provided)
    pub username: Option<String>,
    /// Whether authentication is required
    pub requires_auth: bool,
    /// Whether TLS is enabled
    pub use_tls: bool,
    /// The authentication mechanism (if specified)
    pub auth_mechanism: Option<String>,
    /// The replica set name (if specified)
    pub replica_set: Option<String>,
    /// The auth source database
    pub auth_source: Option<String>,
    /// Whether direct connection mode is enabled
    pub direct_connection: bool,
    /// Error message (if invalid)
    pub error: Option<String>,
}

/// Parse and validate a MongoDB connection string.
///
/// This command parses a MongoDB connection URI and extracts all configuration
/// parameters. It can be used to pre-fill the connection form or validate
/// user-provided connection strings.
///
/// # Arguments
///
/// * `connection_string` - A MongoDB connection URI (mongodb:// or mongodb+srv://)
///
/// # Returns
///
/// A `ParsedConnectionString` containing the extracted parameters or error info.
#[tauri::command]
pub fn parse_mongodb_connection_string_command(
    connection_string: String,
) -> Result<ParsedConnectionString, String> {
    // Validate prefix
    if !connection_string.starts_with("mongodb://")
        && !connection_string.starts_with("mongodb+srv://")
    {
        return Ok(ParsedConnectionString {
            valid: false,
            host: None,
            port: None,
            database: None,
            username: None,
            requires_auth: false,
            use_tls: false,
            auth_mechanism: None,
            replica_set: None,
            auth_source: None,
            direct_connection: false,
            error: Some("Connection string must start with 'mongodb://' or 'mongodb+srv://'".to_string()),
        });
    }

    // Parse the connection string manually for synchronous operation
    parse_connection_string_manual(&connection_string)
}

/// Manual connection string parsing for synchronous operation.
fn parse_connection_string_manual(connection_string: &str) -> Result<ParsedConnectionString, String> {
    // Remove the prefix
    let is_srv = connection_string.starts_with("mongodb+srv://");
    let remainder = connection_string
        .trim_start_matches("mongodb+srv://")
        .trim_start_matches("mongodb://");

    // Split at @ to separate credentials from host
    let (auth_part, host_part) = if remainder.contains('@') {
        let parts: Vec<&str> = remainder.splitn(2, '@').collect();
        (Some(parts[0]), parts.get(1).copied().unwrap_or(""))
    } else {
        (None, remainder)
    };

    // Parse credentials
    let (username, requires_auth) = if let Some(auth) = auth_part {
        if auth.contains(':') {
            let cred_parts: Vec<&str> = auth.splitn(2, ':').collect();
            (Some(urlencoding::decode(cred_parts[0]).unwrap_or_default().into_owned()), true)
        } else {
            (Some(urlencoding::decode(auth).unwrap_or_default().into_owned()), true)
        }
    } else {
        (None, false)
    };

    // Split host/port from database and query string
    let (host_port, path_query) = if host_part.contains('/') {
        let parts: Vec<&str> = host_part.splitn(2, '/').collect();
        (parts[0], parts.get(1).copied().unwrap_or(""))
    } else {
        (host_part, "")
    };

    // Parse host and port
    let (host, port) = if host_port.contains(':') && !host_port.contains(',') {
        // Single host:port
        let parts: Vec<&str> = host_port.splitn(2, ':').collect();
        let port_num = parts.get(1).and_then(|p| p.parse::<u16>().ok());
        (Some(parts[0].to_string()), port_num)
    } else {
        // Multiple hosts (replica set) or no port
        (Some(host_port.split(',').next().unwrap_or(host_port).to_string()), None)
    };

    // Split database from query string
    let (database, query_string) = if path_query.contains('?') {
        let parts: Vec<&str> = path_query.splitn(2, '?').collect();
        (
            if parts[0].is_empty() { None } else { Some(parts[0].to_string()) },
            parts.get(1).copied(),
        )
    } else {
        (
            if path_query.is_empty() { None } else { Some(path_query.to_string()) },
            None,
        )
    };

    // Parse query parameters
    let mut use_tls = is_srv; // SRV always uses TLS
    let mut auth_mechanism = None;
    let mut replica_set = None;
    let mut auth_source = None;
    let mut direct_connection = false;

    if let Some(qs) = query_string {
        for param in qs.split('&') {
            let parts: Vec<&str> = param.splitn(2, '=').collect();
            if parts.len() == 2 {
                let key = parts[0].to_lowercase();
                let value = parts[1];

                match key.as_str() {
                    "tls" | "ssl" => use_tls = value.eq_ignore_ascii_case("true"),
                    "authmechanism" => auth_mechanism = Some(value.to_string()),
                    "replicaset" => replica_set = Some(value.to_string()),
                    "authsource" => auth_source = Some(value.to_string()),
                    "directconnection" => direct_connection = value.eq_ignore_ascii_case("true"),
                    _ => {}
                }
            }
        }
    }

    Ok(ParsedConnectionString {
        valid: true,
        host,
        port: port.or(Some(27017)),
        database,
        username,
        requires_auth,
        use_tls,
        auth_mechanism,
        replica_set,
        auth_source,
        direct_connection,
        error: None,
    })
}

/// Collection details response with schema information.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CollectionDetailsResponse {
    /// Collection metadata
    pub collection: CollectionMetadata,
    /// Field metadata from schema inference
    pub fields: Vec<FieldMetadata>,
    /// Indexes on this collection
    pub indexes: Vec<IndexMetadata>,
    /// Inferred schema information
    pub schema_inference: SchemaInference,
    /// Detected relationships
    pub relationships: Vec<DocumentRelationshipMetadata>,
}

/// Get detailed information about a MongoDB collection.
///
/// This command retrieves comprehensive metadata for a collection including:
///
/// - Collection statistics (document count, size, indexes)
/// - Inferred schema from sampled documents
/// - Field metadata with types, nullability, and patterns
/// - Detected relationships (manual refs, DBRefs, embedded documents)
///
/// # Arguments
///
/// * `workspace_id` - The workspace identifier
/// * `collection_name` - The collection to analyze
///
/// # Returns
///
/// A `CollectionDetailsResponse` containing all metadata.
#[tauri::command]
pub async fn get_collection_details_command(
    workspace_id: String,
    collection_name: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<CollectionDetailsResponse, String> {
    // Get workspace to retrieve connection config
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to load workspace: {}", e))?;

    // Get provider from connection manager
    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to get connection: {}", e))?;

    // Get containers (collections) metadata
    let containers = provider
        .get_containers()
        .await
        .map_err(|e| format!("Failed to get collections: {}", e))?;

    // Find the specific collection
    let collection = containers
        .into_iter()
        .find_map(|c| match c {
            ContainerMetadata::Collection(col) if col.name == collection_name => Some(col),
            _ => None,
        })
        .ok_or_else(|| format!("Collection '{}' not found", collection_name))?;

    // Get container structure (includes fields and schema)
    let structure = provider
        .get_container_structure(&collection_name)
        .await
        .map_err(|e| format!("Failed to get container structure: {}", e))?;

    // Extract fields and schema from container structure
    let (fields, schema_inference) = match structure {
        ContainerStructure::Document { fields, schema_inference, .. } => {
            (fields, schema_inference)
        }
        _ => (Vec::new(), SchemaInference::default()),
    };

    // Get indexes for this collection
    let indexes = provider
        .get_indexes(&collection_name)
        .await
        .unwrap_or_default();

    // Get relationships for this collection
    let all_relationships = provider
        .get_document_relationships()
        .await
        .map_err(|e| format!("Failed to get relationships: {}", e))?;

    let relationships: Vec<_> = all_relationships
        .into_iter()
        .filter(|r| r.from_collection == collection_name)
        .collect();

    Ok(CollectionDetailsResponse {
        collection,
        fields,
        indexes,
        schema_inference,
        relationships,
    })
}

/// MongoDB connection test request.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MongoDBConnectionTestRequest {
    /// Host address
    pub host: String,
    /// Port number
    pub port: Option<u16>,
    /// Database name
    pub database: String,
    /// Authentication database
    pub auth_database: Option<String>,
    /// Username
    pub username: Option<String>,
    /// Password
    pub password: Option<String>,
    /// Authentication mechanism
    pub auth_mechanism: Option<String>,
    /// Enable TLS
    pub use_tls: Option<bool>,
    /// Allow invalid certificates
    pub tls_allow_invalid_certs: Option<bool>,
    /// Connection timeout in milliseconds
    pub connect_timeout_ms: Option<u64>,
    /// Replica set name
    pub replica_set: Option<String>,
    /// Direct connection mode
    pub direct_connection: Option<bool>,
}

/// MongoDB connection test response.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MongoDBConnectionTestResponse {
    /// Whether the connection succeeded
    pub success: bool,
    /// Error message if failed
    pub error: Option<String>,
    /// Server version (if connected)
    pub server_version: Option<String>,
    /// Number of collections in the database
    pub collection_count: Option<usize>,
    /// Total document count across collections
    pub document_count: Option<i64>,
}

/// Test a MongoDB connection with detailed feedback.
///
/// This command tests connectivity to a MongoDB database and returns
/// detailed information about the connection including server version
/// and basic database statistics.
///
/// # Arguments
///
/// * `request` - Connection parameters
///
/// # Returns
///
/// A `MongoDBConnectionTestResponse` with connection status and metadata.
#[tauri::command]
pub async fn test_mongodb_connection_command(
    request: MongoDBConnectionTestRequest,
) -> Result<MongoDBConnectionTestResponse, String> {
    use crate::database::providers::mongodb::MongoDBProvider;

    // Build configuration
    let mut config = MongoDBConfig::new(&request.host, &request.database)
        .with_port(request.port.unwrap_or(27017));

    if let (Some(username), Some(password)) = (&request.username, &request.password) {
        config = config.with_credentials(username, password);
    }

    if let Some(auth_db) = &request.auth_database {
        config = config.with_auth_database(auth_db);
    }

    if let Some(mechanism_str) = &request.auth_mechanism {
        if let Some(mechanism) = MongoAuthMechanism::from_str(mechanism_str) {
            config = config.with_auth_mechanism(mechanism);
        }
    }

    if let Some(use_tls) = request.use_tls {
        config = config.with_tls(use_tls);
    }

    if let Some(allow_invalid) = request.tls_allow_invalid_certs {
        config = config.with_tls_allow_invalid_certs(allow_invalid);
    }

    if let Some(timeout) = request.connect_timeout_ms {
        config = config.with_timeout_ms(timeout);
    }

    if let Some(rs) = &request.replica_set {
        config = config.with_replica_set(rs);
    }

    if let Some(direct) = request.direct_connection {
        config = config.with_direct_connection(direct);
    }

    // Create provider and test connection
    let mut provider = MongoDBProvider::new();

    match provider.connect(ConnectionConfig::MongoDB(config)).await {
        Ok(_) => {
            // Get connection statistics using the trait method
            let containers = provider.get_containers().await.unwrap_or_default();
            let collection_count = containers.len();

            // Calculate total document count
            let document_count: i64 = containers
                .iter()
                .filter_map(|c| match c {
                    ContainerMetadata::Collection(col) => col.estimated_document_count,
                    _ => None,
                })
                .sum();

            // Get server version
            let server_version = provider.version().await.ok();

            Ok(MongoDBConnectionTestResponse {
                success: true,
                error: None,
                server_version,
                collection_count: Some(collection_count),
                document_count: Some(document_count),
            })
        }
        Err(e) => Ok(MongoDBConnectionTestResponse {
            success: false,
            error: Some(e.to_string()),
            server_version: None,
            collection_count: None,
            document_count: None,
        }),
    }
}

/// Get schema inference for a MongoDB collection.
///
/// This command performs detailed schema analysis on a collection by
/// sampling documents and analyzing their structure.
///
/// # Arguments
///
/// * `workspace_id` - The workspace identifier
/// * `collection_name` - The collection to analyze
///
/// # Returns
///
/// The inferred schema information.
#[tauri::command]
pub async fn get_mongodb_schema_command(
    workspace_id: String,
    collection_name: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<SchemaInference, String> {
    let details = get_collection_details_command(
        workspace_id,
        collection_name,
        pool,
        connection_manager,
    )
    .await?;

    Ok(details.schema_inference)
}

/// Get field metadata for a MongoDB collection.
///
/// This command returns detailed field information including types,
/// presence ratios, and statistics.
///
/// # Arguments
///
/// * `workspace_id` - The workspace identifier
/// * `collection_name` - The collection to analyze
///
/// # Returns
///
/// A list of field metadata.
#[tauri::command]
pub async fn get_mongodb_fields_command(
    workspace_id: String,
    collection_name: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<Vec<FieldMetadata>, String> {
    let details = get_collection_details_command(
        workspace_id,
        collection_name,
        pool,
        connection_manager,
    )
    .await?;

    Ok(details.fields)
}

/// Get document relationships for a MongoDB database.
///
/// This command analyzes collections for relationships including:
///
/// - Manual references (ObjectId fields referencing other collections)
/// - DBRefs (explicit reference format)
/// - Embedded documents
/// - Array references
///
/// # Arguments
///
/// * `workspace_id` - The workspace identifier
///
/// # Returns
///
/// A list of detected relationships.
#[tauri::command]
pub async fn get_mongodb_relationships_command(
    workspace_id: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<Vec<DocumentRelationshipMetadata>, String> {
    // Get workspace to retrieve connection config
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to load workspace: {}", e))?;

    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config)
        .await
        .map_err(|e| format!("Failed to get connection: {}", e))?;

    provider
        .get_document_relationships()
        .await
        .map_err(|e| format!("Failed to get relationships: {}", e))
}

/// Query raw documents from a document database container.
///
/// This command returns documents as raw JSON objects without flattening,
/// preserving the full document structure including nested objects and arrays.
/// This is useful for displaying documents in a JSON viewer UI.
///
/// Supports any document database paradigm (MongoDB, CouchDB, etc.) that
/// implements the `query_container` provider trait method.
///
/// # Arguments
///
/// * `workspace_id` - The workspace identifier
/// * `collection_name` - The container name (collection/bucket/etc.)
/// * `limit` - Maximum number of documents to return
/// * `offset` - Number of documents to skip for pagination
///
/// # Returns
///
/// A `CollectionData` containing raw JSON documents and pagination info.
#[tauri::command]
pub async fn query_collection_documents_command(
    workspace_id: String,
    collection_name: String,
    limit: usize,
    offset: usize,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<CollectionData, String> {
    // Get workspace to retrieve connection config
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to load workspace: {}", e))?;

    // Get provider from connection manager
    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to get connection: {}", e))?;

    // Query the container (collection)
    let container_data = provider
        .query_container(&collection_name, limit, offset)
        .await
        .map_err(|e| format!("Failed to query collection: {}", e))?;

    // Extract CollectionData from ContainerData
    match container_data {
        ContainerData::Collection(collection_data) => Ok(collection_data),
        ContainerData::Table(table_data) => {
            // Convert table data to collection format (shouldn't happen for MongoDB)
            Ok(CollectionData {
                documents: table_data
                    .rows
                    .into_iter()
                    .map(|row| {
                        let mut obj = serde_json::Map::new();
                        for (i, col) in table_data.columns.iter().enumerate() {
                            if let Some(val) = row.get(i) {
                                obj.insert(col.clone(), val.clone());
                            }
                        }
                        serde_json::Value::Object(obj)
                    })
                    .collect(),
                total_count: table_data.total_count,
                field_names: table_data.columns,
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_simple_connection_string() {
        let result = parse_connection_string_manual("mongodb://localhost:27017/mydb").unwrap();

        assert!(result.valid);
        assert_eq!(result.host, Some("localhost".to_string()));
        assert_eq!(result.port, Some(27017));
        assert_eq!(result.database, Some("mydb".to_string()));
        assert!(!result.requires_auth);
    }

    #[test]
    fn test_parse_connection_string_with_auth() {
        let result = parse_connection_string_manual("mongodb://user:pass@localhost:27017/mydb?authSource=admin").unwrap();

        assert!(result.valid);
        assert_eq!(result.username, Some("user".to_string()));
        assert!(result.requires_auth);
        assert_eq!(result.auth_source, Some("admin".to_string()));
    }

    #[test]
    fn test_parse_connection_string_with_options() {
        let result = parse_connection_string_manual(
            "mongodb://localhost:27017/mydb?tls=true&replicaSet=rs0&directConnection=true"
        ).unwrap();

        assert!(result.valid);
        assert!(result.use_tls);
        assert_eq!(result.replica_set, Some("rs0".to_string()));
        assert!(result.direct_connection);
    }

    #[test]
    fn test_parse_srv_connection_string() {
        let result = parse_connection_string_manual("mongodb+srv://cluster.example.com/mydb").unwrap();

        assert!(result.valid);
        assert!(result.use_tls); // SRV always uses TLS
        assert_eq!(result.host, Some("cluster.example.com".to_string()));
    }

    #[test]
    fn test_parse_connection_string_url_encoded() {
        let result = parse_connection_string_manual("mongodb://user%40domain:p%40ss@localhost:27017/mydb").unwrap();

        assert!(result.valid);
        assert_eq!(result.username, Some("user@domain".to_string()));
    }

    #[test]
    fn test_invalid_connection_string_prefix() {
        let result = parse_mongodb_connection_string_command("http://localhost:27017".to_string()).unwrap();

        assert!(!result.valid);
        assert!(result.error.is_some());
    }
}
