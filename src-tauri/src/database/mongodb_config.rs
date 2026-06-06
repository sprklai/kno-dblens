//! MongoDB connection configuration.
//!
//! This module provides configuration types for MongoDB connections,
//! including authentication mechanisms, TLS/SSL settings, and SSH tunneling.

use serde::{Deserialize, Serialize};

use super::metadata::DatabaseType;
use super::methods::DatabaseTarget;
use super::ssh::SshConfig;

/// Default MongoDB port.
pub const DEFAULT_MONGODB_PORT: u16 = 27017;

/// MongoDB connection configuration.
///
/// This struct contains all the configuration needed to connect to a MongoDB
/// database, including authentication, TLS, and SSH tunnel settings.
///
/// # Connection Methods
///
/// MongoDB supports multiple connection approaches:
///
/// 1. **Connection String**: Standard MongoDB URI format
/// 2. **Host/Port**: Direct connection configuration
/// 3. **SSH Tunnel**: Connection through an SSH bastion host
///
/// # Example
///
/// ```rust,ignore
/// let config = MongoDBConfig::new("localhost", "mydb")
///     .with_credentials("user", "password")
///     .with_tls(true);
/// ```
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MongoDBConfig {
    /// Host address (hostname or IP)
    pub host: String,
    /// Port number (defaults to 27017)
    #[serde(default = "default_port")]
    pub port: u16,
    /// Target database name
    pub database: String,
    /// Authentication database (defaults to "admin")
    #[serde(default = "default_auth_database")]
    pub auth_database: String,
    /// Username for authentication
    pub username: Option<String>,
    /// Password (stored in keyring, not serialized)
    #[serde(skip_serializing)]
    pub password: Option<String>,
    /// Authentication mechanism
    pub auth_mechanism: Option<MongoAuthMechanism>,
    /// Enable TLS/SSL
    #[serde(default)]
    pub use_tls: bool,
    /// Allow invalid TLS certificates (development only)
    #[serde(default)]
    pub tls_allow_invalid_certificates: bool,
    /// Optional SSH tunnel configuration
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ssh_tunnel: Option<SshConfig>,
    /// Connection timeout in milliseconds
    pub connect_timeout_ms: Option<u64>,
    /// Replica set name (if connecting to a replica set)
    pub replica_set: Option<String>,
    /// Application name (for server logs)
    pub app_name: Option<String>,
    /// Direct connection mode (bypass replica set discovery)
    #[serde(default)]
    pub direct_connection: bool,
}

fn default_port() -> u16 {
    DEFAULT_MONGODB_PORT
}

fn default_auth_database() -> String {
    "admin".to_string()
}

impl MongoDBConfig {
    /// Create a new MongoDB configuration with minimal required fields.
    pub fn new(host: impl Into<String>, database: impl Into<String>) -> Self {
        Self {
            host: host.into(),
            port: DEFAULT_MONGODB_PORT,
            database: database.into(),
            auth_database: "admin".to_string(),
            username: None,
            password: None,
            auth_mechanism: None,
            use_tls: false,
            tls_allow_invalid_certificates: false,
            ssh_tunnel: None,
            connect_timeout_ms: None,
            replica_set: None,
            app_name: None,
            direct_connection: false,
        }
    }

    /// Set the port number.
    pub fn with_port(mut self, port: u16) -> Self {
        self.port = port;
        self
    }

    /// Set the authentication credentials.
    pub fn with_credentials(
        mut self,
        username: impl Into<String>,
        password: impl Into<String>,
    ) -> Self {
        self.username = Some(username.into());
        self.password = Some(password.into());
        self
    }

    /// Set the authentication database.
    pub fn with_auth_database(mut self, auth_database: impl Into<String>) -> Self {
        self.auth_database = auth_database.into();
        self
    }

    /// Set the authentication mechanism.
    pub fn with_auth_mechanism(mut self, mechanism: MongoAuthMechanism) -> Self {
        self.auth_mechanism = Some(mechanism);
        self
    }

    /// Enable or disable TLS/SSL.
    pub fn with_tls(mut self, use_tls: bool) -> Self {
        self.use_tls = use_tls;
        self
    }

    /// Allow invalid TLS certificates (development only).
    pub fn with_tls_allow_invalid_certs(mut self, allow: bool) -> Self {
        self.tls_allow_invalid_certificates = allow;
        self
    }

    /// Set the SSH tunnel configuration.
    pub fn with_ssh_tunnel(mut self, ssh_config: SshConfig) -> Self {
        self.ssh_tunnel = Some(ssh_config);
        self
    }

    /// Set the connection timeout in milliseconds.
    pub fn with_timeout_ms(mut self, timeout_ms: u64) -> Self {
        self.connect_timeout_ms = Some(timeout_ms);
        self
    }

    /// Set the replica set name.
    pub fn with_replica_set(mut self, replica_set: impl Into<String>) -> Self {
        self.replica_set = Some(replica_set.into());
        self
    }

    /// Set the application name.
    pub fn with_app_name(mut self, app_name: impl Into<String>) -> Self {
        self.app_name = Some(app_name.into());
        self
    }

    /// Enable direct connection mode (bypass replica set discovery).
    pub fn with_direct_connection(mut self, direct: bool) -> Self {
        self.direct_connection = direct;
        self
    }

    /// Convert to DatabaseTarget for use with connection methods layer.
    ///
    /// This allows MongoDB to integrate with the existing connection
    /// infrastructure (SshTunnelResolver, DirectTcpResolver, etc.)
    pub fn to_database_target(&self) -> DatabaseTarget {
        let mut target = DatabaseTarget::new(
            DatabaseType::MongoDB,
            &self.database,
            self.username.as_deref().unwrap_or_default(),
        );

        if let Some(pwd) = &self.password {
            target = target.with_password(pwd.clone());
        }

        if self.use_tls {
            target = target.with_ssl(true);
        }

        target
    }

    /// Build a MongoDB connection URI from this configuration.
    ///
    /// This creates a standard MongoDB connection string that can be
    /// used with the MongoDB driver.
    ///
    /// # Arguments
    ///
    /// * `effective_host` - The host to use (may differ from config if using SSH tunnel)
    /// * `effective_port` - The port to use (may differ from config if using SSH tunnel)
    pub fn build_uri(&self, effective_host: &str, effective_port: u16) -> String {
        let mut uri = String::from("mongodb://");

        // Add credentials if present
        if let (Some(username), Some(password)) = (&self.username, &self.password) {
            // URL encode username and password
            let encoded_user = urlencoding::encode(username);
            let encoded_pass = urlencoding::encode(password);
            uri.push_str(&format!("{}:{}@", encoded_user, encoded_pass));
        }

        // Add host and port
        uri.push_str(&format!("{}:{}", effective_host, effective_port));

        // Add database
        uri.push('/');
        uri.push_str(&self.database);

        // Build query parameters
        let mut params = Vec::new();

        // Auth source
        if self.auth_database != "admin" || self.username.is_some() {
            params.push(format!("authSource={}", self.auth_database));
        }

        // Auth mechanism
        if let Some(mechanism) = &self.auth_mechanism {
            params.push(format!("authMechanism={}", mechanism.as_str()));
        }

        // TLS
        if self.use_tls {
            params.push("tls=true".to_string());
            if self.tls_allow_invalid_certificates {
                params.push("tlsAllowInvalidCertificates=true".to_string());
            }
        }

        // Replica set
        if let Some(rs) = &self.replica_set {
            params.push(format!("replicaSet={}", rs));
        }

        // Direct connection
        if self.direct_connection {
            params.push("directConnection=true".to_string());
        }

        // Connection timeout
        if let Some(timeout) = self.connect_timeout_ms {
            params.push(format!("connectTimeoutMS={}", timeout));
        }

        // App name
        if let Some(app) = &self.app_name {
            params.push(format!("appName={}", urlencoding::encode(app)));
        }

        // Append query parameters
        if !params.is_empty() {
            uri.push('?');
            uri.push_str(&params.join("&"));
        }

        uri
    }

    /// Check if this configuration uses authentication.
    pub fn uses_auth(&self) -> bool {
        self.username.is_some() && self.password.is_some()
    }

    /// Check if this configuration uses an SSH tunnel.
    pub fn uses_ssh_tunnel(&self) -> bool {
        self.ssh_tunnel.is_some()
    }
}

/// MongoDB authentication mechanisms.
///
/// MongoDB supports multiple authentication mechanisms. The most common
/// are SCRAM-SHA-256 (default for MongoDB 4.0+) and SCRAM-SHA-1.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MongoAuthMechanism {
    /// SCRAM-SHA-1 (default for MongoDB 3.x)
    #[serde(rename = "SCRAM-SHA-1")]
    ScramSha1,
    /// SCRAM-SHA-256 (default for MongoDB 4.0+)
    #[serde(rename = "SCRAM-SHA-256")]
    ScramSha256,
    /// X.509 certificate authentication
    #[serde(rename = "MONGODB-X509")]
    MongoDbX509,
    /// Kerberos (GSSAPI)
    #[serde(rename = "GSSAPI")]
    Gssapi,
    /// LDAP (PLAIN)
    #[serde(rename = "PLAIN")]
    Plain,
    /// AWS IAM authentication
    #[serde(rename = "MONGODB-AWS")]
    MongoDbAws,
}

impl MongoAuthMechanism {
    /// Get the string representation for use in connection strings.
    pub fn as_str(&self) -> &'static str {
        match self {
            MongoAuthMechanism::ScramSha1 => "SCRAM-SHA-1",
            MongoAuthMechanism::ScramSha256 => "SCRAM-SHA-256",
            MongoAuthMechanism::MongoDbX509 => "MONGODB-X509",
            MongoAuthMechanism::Gssapi => "GSSAPI",
            MongoAuthMechanism::Plain => "PLAIN",
            MongoAuthMechanism::MongoDbAws => "MONGODB-AWS",
        }
    }

    /// Parse an authentication mechanism from a string.
    pub fn from_str(s: &str) -> Option<Self> {
        match s.to_uppercase().as_str() {
            "SCRAM-SHA-1" => Some(MongoAuthMechanism::ScramSha1),
            "SCRAM-SHA-256" => Some(MongoAuthMechanism::ScramSha256),
            "MONGODB-X509" => Some(MongoAuthMechanism::MongoDbX509),
            "GSSAPI" => Some(MongoAuthMechanism::Gssapi),
            "PLAIN" => Some(MongoAuthMechanism::Plain),
            "MONGODB-AWS" => Some(MongoAuthMechanism::MongoDbAws),
            _ => None,
        }
    }
}

impl std::fmt::Display for MongoAuthMechanism {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.as_str())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mongodb_config_new() {
        let config = MongoDBConfig::new("localhost", "mydb");

        assert_eq!(config.host, "localhost");
        assert_eq!(config.port, 27017);
        assert_eq!(config.database, "mydb");
        assert_eq!(config.auth_database, "admin");
        assert!(config.username.is_none());
        assert!(config.password.is_none());
        assert!(!config.use_tls);
    }

    #[test]
    fn test_mongodb_config_builder() {
        let config = MongoDBConfig::new("mongo.example.com", "testdb")
            .with_port(27018)
            .with_credentials("admin", "secret")
            .with_auth_database("authdb")
            .with_auth_mechanism(MongoAuthMechanism::ScramSha256)
            .with_tls(true)
            .with_timeout_ms(5000)
            .with_replica_set("rs0")
            .with_app_name("MyApp");

        assert_eq!(config.host, "mongo.example.com");
        assert_eq!(config.port, 27018);
        assert_eq!(config.database, "testdb");
        assert_eq!(config.auth_database, "authdb");
        assert_eq!(config.username, Some("admin".to_string()));
        assert_eq!(config.password, Some("secret".to_string()));
        assert_eq!(config.auth_mechanism, Some(MongoAuthMechanism::ScramSha256));
        assert!(config.use_tls);
        assert_eq!(config.connect_timeout_ms, Some(5000));
        assert_eq!(config.replica_set, Some("rs0".to_string()));
        assert_eq!(config.app_name, Some("MyApp".to_string()));
    }

    #[test]
    fn test_mongodb_config_to_database_target() {
        let config = MongoDBConfig::new("localhost", "mydb")
            .with_credentials("user", "pass")
            .with_tls(true);

        let target = config.to_database_target();

        assert_eq!(target.database_type, DatabaseType::MongoDB);
        assert_eq!(target.database, "mydb");
        assert_eq!(target.username, "user");
        assert_eq!(target.password, Some("pass".to_string()));
        assert!(target.ssl_enabled());
    }

    #[test]
    fn test_mongodb_config_build_uri_basic() {
        let config = MongoDBConfig::new("localhost", "mydb");

        let uri = config.build_uri("localhost", 27017);

        assert_eq!(uri, "mongodb://localhost:27017/mydb");
    }

    #[test]
    fn test_mongodb_config_build_uri_with_auth() {
        let config = MongoDBConfig::new("localhost", "mydb")
            .with_credentials("user", "p@ss:word");

        let uri = config.build_uri("localhost", 27017);

        assert!(uri.starts_with("mongodb://user:p%40ss%3Aword@localhost:27017/mydb"));
        assert!(uri.contains("authSource=admin"));
    }

    #[test]
    fn test_mongodb_config_build_uri_with_options() {
        let config = MongoDBConfig::new("localhost", "mydb")
            .with_credentials("user", "pass")
            .with_auth_mechanism(MongoAuthMechanism::ScramSha256)
            .with_tls(true)
            .with_replica_set("rs0")
            .with_timeout_ms(5000);

        let uri = config.build_uri("localhost", 27017);

        assert!(uri.contains("authMechanism=SCRAM-SHA-256"));
        assert!(uri.contains("tls=true"));
        assert!(uri.contains("replicaSet=rs0"));
        assert!(uri.contains("connectTimeoutMS=5000"));
    }

    #[test]
    fn test_mongodb_config_build_uri_ssh_tunnel() {
        // When using SSH tunnel, the effective host/port differs from config
        let config = MongoDBConfig::new("db.internal", "mydb");

        // SSH tunnel maps local port to remote database
        let uri = config.build_uri("127.0.0.1", 27018);

        assert_eq!(uri, "mongodb://127.0.0.1:27018/mydb");
    }

    #[test]
    fn test_mongodb_config_uses_auth() {
        let no_auth = MongoDBConfig::new("localhost", "mydb");
        assert!(!no_auth.uses_auth());

        let with_auth = MongoDBConfig::new("localhost", "mydb")
            .with_credentials("user", "pass");
        assert!(with_auth.uses_auth());
    }

    #[test]
    fn test_mongo_auth_mechanism_as_str() {
        assert_eq!(MongoAuthMechanism::ScramSha1.as_str(), "SCRAM-SHA-1");
        assert_eq!(MongoAuthMechanism::ScramSha256.as_str(), "SCRAM-SHA-256");
        assert_eq!(MongoAuthMechanism::MongoDbX509.as_str(), "MONGODB-X509");
        assert_eq!(MongoAuthMechanism::Gssapi.as_str(), "GSSAPI");
        assert_eq!(MongoAuthMechanism::Plain.as_str(), "PLAIN");
        assert_eq!(MongoAuthMechanism::MongoDbAws.as_str(), "MONGODB-AWS");
    }

    #[test]
    fn test_mongo_auth_mechanism_from_str() {
        assert_eq!(
            MongoAuthMechanism::from_str("SCRAM-SHA-256"),
            Some(MongoAuthMechanism::ScramSha256)
        );
        assert_eq!(
            MongoAuthMechanism::from_str("scram-sha-256"),
            Some(MongoAuthMechanism::ScramSha256)
        );
        assert_eq!(MongoAuthMechanism::from_str("invalid"), None);
    }

    #[test]
    fn test_mongo_auth_mechanism_display() {
        assert_eq!(MongoAuthMechanism::ScramSha256.to_string(), "SCRAM-SHA-256");
    }

    #[test]
    fn test_mongodb_config_serialization() {
        let config = MongoDBConfig::new("localhost", "mydb")
            .with_credentials("user", "pass")
            .with_tls(true);

        let json = serde_json::to_string(&config).unwrap();

        // Verify camelCase serialization
        assert!(json.contains("\"authDatabase\""));
        assert!(json.contains("\"useTls\""));
        // Password should NOT be serialized
        assert!(!json.contains("\"password\""));
        assert!(!json.contains("\"pass\""));
    }

    #[test]
    fn test_mongodb_config_deserialization() {
        let json = r#"{
            "host": "localhost",
            "port": 27017,
            "database": "mydb",
            "authDatabase": "admin",
            "useTls": true
        }"#;

        let config: MongoDBConfig = serde_json::from_str(json).unwrap();

        assert_eq!(config.host, "localhost");
        assert_eq!(config.port, 27017);
        assert_eq!(config.database, "mydb");
        assert!(config.use_tls);
    }
}
