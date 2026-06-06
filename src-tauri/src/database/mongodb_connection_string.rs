//! MongoDB connection string parser.
//!
//! This module provides parsing for MongoDB connection strings (URIs) into
//! `MongoDBConfig` structures. It supports the standard MongoDB URI format.
//!
//! # URI Format
//!
//! MongoDB connection strings follow this format:
//! ```text
//! mongodb://[username:password@]host[:port][/database][?options]
//! mongodb+srv://[username:password@]host[/database][?options]
//! ```
//!
//! # Examples
//!
//! ```rust,ignore
//! // Basic connection
//! let config = parse_connection_string("mongodb://localhost/mydb")?;
//!
//! // With authentication
//! let config = parse_connection_string("mongodb://user:pass@localhost/mydb")?;
//!
//! // With options
//! let config = parse_connection_string(
//!     "mongodb://user:pass@localhost/mydb?authSource=admin&tls=true"
//! )?;
//! ```

use super::mongodb_config::{MongoAuthMechanism, MongoDBConfig, DEFAULT_MONGODB_PORT};

/// Errors that can occur when parsing a MongoDB connection string.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ParseError {
    /// Invalid URI scheme (must be mongodb:// or mongodb+srv://)
    InvalidScheme(String),
    /// Missing host in URI
    MissingHost,
    /// Invalid host format
    InvalidHost(String),
    /// Invalid port number
    InvalidPort(String),
    /// Missing database name
    MissingDatabase,
    /// Invalid URL encoding
    InvalidEncoding(String),
    /// Invalid option format
    InvalidOption(String),
    /// Unsupported option value
    UnsupportedOption(String, String),
}

impl std::fmt::Display for ParseError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ParseError::InvalidScheme(s) => write!(f, "Invalid URI scheme: {}", s),
            ParseError::MissingHost => write!(f, "Missing host in connection string"),
            ParseError::InvalidHost(s) => write!(f, "Invalid host format: {}", s),
            ParseError::InvalidPort(s) => write!(f, "Invalid port number: {}", s),
            ParseError::MissingDatabase => write!(f, "Missing database name in connection string"),
            ParseError::InvalidEncoding(s) => write!(f, "Invalid URL encoding: {}", s),
            ParseError::InvalidOption(s) => write!(f, "Invalid option format: {}", s),
            ParseError::UnsupportedOption(k, v) => {
                write!(f, "Unsupported option value for {}: {}", k, v)
            }
        }
    }
}

impl std::error::Error for ParseError {}

/// Parse a MongoDB connection string into a `MongoDBConfig`.
///
/// This function parses the standard MongoDB URI format and extracts
/// all configuration options into a `MongoDBConfig` struct.
///
/// # Arguments
///
/// * `uri` - A MongoDB connection string (URI)
///
/// # Returns
///
/// A `Result` containing either the parsed `MongoDBConfig` or a `ParseError`.
///
/// # Example
///
/// ```rust,ignore
/// let config = parse_connection_string("mongodb://localhost:27017/mydb")?;
/// assert_eq!(config.host, "localhost");
/// assert_eq!(config.port, 27017);
/// assert_eq!(config.database, "mydb");
/// ```
pub fn parse_connection_string(uri: &str) -> Result<MongoDBConfig, ParseError> {
    // Check and strip scheme
    let remaining = if uri.starts_with("mongodb+srv://") {
        // SRV records imply TLS and replica set discovery
        uri.strip_prefix("mongodb+srv://").unwrap()
    } else if uri.starts_with("mongodb://") {
        uri.strip_prefix("mongodb://").unwrap()
    } else {
        return Err(ParseError::InvalidScheme(
            uri.split("://")
                .next()
                .unwrap_or("unknown")
                .to_string(),
        ));
    };

    // Split into auth+host and path+query parts
    let (host_part, path_part) = match remaining.find('/') {
        Some(i) => (&remaining[..i], Some(&remaining[i + 1..])),
        None => (remaining, None),
    };

    // Parse credentials if present
    let (credentials, host_part) = match host_part.rfind('@') {
        Some(i) => {
            let creds = &host_part[..i];
            let host = &host_part[i + 1..];
            (Some(creds), host)
        }
        None => (None, host_part),
    };

    // Parse username and password
    let (username, password) = if let Some(creds) = credentials {
        match creds.find(':') {
            Some(i) => {
                let user = url_decode(&creds[..i])?;
                let pass = url_decode(&creds[i + 1..])?;
                (Some(user), Some(pass))
            }
            None => {
                let user = url_decode(creds)?;
                (Some(user), None)
            }
        }
    } else {
        (None, None)
    };

    // Parse host and port (handle replica set seeds - take first host only)
    let first_host = host_part.split(',').next().unwrap_or(host_part);
    let (host, port) = match first_host.rfind(':') {
        Some(i) => {
            let h = &first_host[..i];
            let p = &first_host[i + 1..];
            let port_num = p.parse::<u16>().map_err(|_| ParseError::InvalidPort(p.to_string()))?;
            (h.to_string(), port_num)
        }
        None => (first_host.to_string(), DEFAULT_MONGODB_PORT),
    };

    if host.is_empty() {
        return Err(ParseError::MissingHost);
    }

    // Parse database and query string
    let (database, query_string) = if let Some(path) = path_part {
        match path.find('?') {
            Some(i) => {
                let db = &path[..i];
                let query = &path[i + 1..];
                (db.to_string(), Some(query))
            }
            None => (path.to_string(), None),
        }
    } else {
        (String::new(), None)
    };

    // Start building config
    let mut config = MongoDBConfig::new(&host, &database).with_port(port);

    if let Some(user) = username {
        if let Some(pass) = password {
            config = config.with_credentials(user, pass);
        } else {
            config.username = Some(user);
        }
    }

    // Parse query options
    if let Some(query) = query_string {
        config = parse_options(config, query)?;
    }

    Ok(config)
}

/// Parse URI query options and apply them to the config.
fn parse_options(mut config: MongoDBConfig, query: &str) -> Result<MongoDBConfig, ParseError> {
    for param in query.split('&') {
        if param.is_empty() {
            continue;
        }

        let (key, value) = match param.find('=') {
            Some(i) => (&param[..i], &param[i + 1..]),
            None => return Err(ParseError::InvalidOption(param.to_string())),
        };

        let value = url_decode(value)?;

        match key.to_lowercase().as_str() {
            "authsource" => {
                config = config.with_auth_database(value);
            }
            "authmechanism" => {
                if let Some(mech) = MongoAuthMechanism::from_str(&value) {
                    config = config.with_auth_mechanism(mech);
                } else {
                    return Err(ParseError::UnsupportedOption(
                        "authMechanism".to_string(),
                        value,
                    ));
                }
            }
            "tls" | "ssl" => {
                let enabled = parse_bool(&value)
                    .ok_or_else(|| ParseError::UnsupportedOption(key.to_string(), value.clone()))?;
                config = config.with_tls(enabled);
            }
            "tlsallowinvalidcertificates" => {
                let allow = parse_bool(&value)
                    .ok_or_else(|| ParseError::UnsupportedOption(key.to_string(), value.clone()))?;
                config = config.with_tls_allow_invalid_certs(allow);
            }
            "replicaset" => {
                config = config.with_replica_set(value);
            }
            "directconnection" => {
                let direct = parse_bool(&value)
                    .ok_or_else(|| ParseError::UnsupportedOption(key.to_string(), value.clone()))?;
                config = config.with_direct_connection(direct);
            }
            "connecttimeoutms" => {
                let timeout = value
                    .parse::<u64>()
                    .map_err(|_| ParseError::UnsupportedOption(key.to_string(), value.clone()))?;
                config = config.with_timeout_ms(timeout);
            }
            "appname" => {
                config = config.with_app_name(value);
            }
            // Ignore unknown options for forward compatibility
            _ => {}
        }
    }

    Ok(config)
}

/// Decode URL-encoded string.
fn url_decode(s: &str) -> Result<String, ParseError> {
    urlencoding::decode(s)
        .map(|cow| cow.into_owned())
        .map_err(|e| ParseError::InvalidEncoding(e.to_string()))
}

/// Parse a boolean value from common string representations.
fn parse_bool(s: &str) -> Option<bool> {
    match s.to_lowercase().as_str() {
        "true" | "1" | "yes" => Some(true),
        "false" | "0" | "no" => Some(false),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_basic_uri() {
        let config = parse_connection_string("mongodb://localhost/mydb").unwrap();

        assert_eq!(config.host, "localhost");
        assert_eq!(config.port, 27017);
        assert_eq!(config.database, "mydb");
        assert!(config.username.is_none());
        assert!(config.password.is_none());
    }

    #[test]
    fn test_parse_with_port() {
        let config = parse_connection_string("mongodb://localhost:27018/mydb").unwrap();

        assert_eq!(config.host, "localhost");
        assert_eq!(config.port, 27018);
        assert_eq!(config.database, "mydb");
    }

    #[test]
    fn test_parse_with_credentials() {
        let config = parse_connection_string("mongodb://user:password@localhost/mydb").unwrap();

        assert_eq!(config.host, "localhost");
        assert_eq!(config.username, Some("user".to_string()));
        assert_eq!(config.password, Some("password".to_string()));
    }

    #[test]
    fn test_parse_with_encoded_credentials() {
        let config =
            parse_connection_string("mongodb://user%40domain:p%40ss%3Aword@localhost/mydb")
                .unwrap();

        assert_eq!(config.username, Some("user@domain".to_string()));
        assert_eq!(config.password, Some("p@ss:word".to_string()));
    }

    #[test]
    fn test_parse_with_auth_source() {
        let config =
            parse_connection_string("mongodb://user:pass@localhost/mydb?authSource=admin").unwrap();

        assert_eq!(config.auth_database, "admin");
    }

    #[test]
    fn test_parse_with_auth_mechanism() {
        let config = parse_connection_string(
            "mongodb://user:pass@localhost/mydb?authMechanism=SCRAM-SHA-256",
        )
        .unwrap();

        assert_eq!(
            config.auth_mechanism,
            Some(MongoAuthMechanism::ScramSha256)
        );
    }

    #[test]
    fn test_parse_with_tls() {
        let config =
            parse_connection_string("mongodb://localhost/mydb?tls=true").unwrap();

        assert!(config.use_tls);
    }

    #[test]
    fn test_parse_with_ssl_alias() {
        let config =
            parse_connection_string("mongodb://localhost/mydb?ssl=true").unwrap();

        assert!(config.use_tls);
    }

    #[test]
    fn test_parse_with_replica_set() {
        let config =
            parse_connection_string("mongodb://localhost/mydb?replicaSet=rs0").unwrap();

        assert_eq!(config.replica_set, Some("rs0".to_string()));
    }

    #[test]
    fn test_parse_with_multiple_options() {
        let config = parse_connection_string(
            "mongodb://user:pass@localhost:27018/mydb?authSource=admin&tls=true&replicaSet=rs0&connectTimeoutMS=5000",
        )
        .unwrap();

        assert_eq!(config.host, "localhost");
        assert_eq!(config.port, 27018);
        assert_eq!(config.username, Some("user".to_string()));
        assert_eq!(config.auth_database, "admin");
        assert!(config.use_tls);
        assert_eq!(config.replica_set, Some("rs0".to_string()));
        assert_eq!(config.connect_timeout_ms, Some(5000));
    }

    #[test]
    fn test_parse_replica_set_hosts() {
        // When multiple hosts are provided, we take the first one
        let config = parse_connection_string(
            "mongodb://host1:27017,host2:27018,host3:27019/mydb?replicaSet=rs0",
        )
        .unwrap();

        assert_eq!(config.host, "host1");
        assert_eq!(config.port, 27017);
    }

    #[test]
    fn test_parse_srv_scheme() {
        let config =
            parse_connection_string("mongodb+srv://cluster.mongodb.net/mydb").unwrap();

        assert_eq!(config.host, "cluster.mongodb.net");
        assert_eq!(config.database, "mydb");
    }

    #[test]
    fn test_parse_direct_connection() {
        let config =
            parse_connection_string("mongodb://localhost/mydb?directConnection=true").unwrap();

        assert!(config.direct_connection);
    }

    #[test]
    fn test_parse_app_name() {
        let config =
            parse_connection_string("mongodb://localhost/mydb?appName=MyApp").unwrap();

        assert_eq!(config.app_name, Some("MyApp".to_string()));
    }

    #[test]
    fn test_invalid_scheme() {
        let result = parse_connection_string("postgres://localhost/mydb");
        assert!(matches!(result, Err(ParseError::InvalidScheme(_))));
    }

    #[test]
    fn test_missing_host() {
        let result = parse_connection_string("mongodb:///mydb");
        assert!(matches!(result, Err(ParseError::MissingHost)));
    }

    #[test]
    fn test_invalid_port() {
        let result = parse_connection_string("mongodb://localhost:abc/mydb");
        assert!(matches!(result, Err(ParseError::InvalidPort(_))));
    }

    #[test]
    fn test_invalid_option() {
        let result = parse_connection_string("mongodb://localhost/mydb?invalidoption");
        assert!(matches!(result, Err(ParseError::InvalidOption(_))));
    }

    #[test]
    fn test_roundtrip() {
        // Parse a URI, build a new one from the config, and verify key values
        let original = "mongodb://user:pass@localhost:27018/mydb?authSource=admin&tls=true";
        let config = parse_connection_string(original).unwrap();

        // Build new URI
        let uri = config.build_uri("localhost", 27018);

        // Verify it contains expected parts
        assert!(uri.starts_with("mongodb://user:pass@localhost:27018/mydb"));
        assert!(uri.contains("tls=true"));
        assert!(uri.contains("authSource=admin"));
    }
}
