//! Local file connection resolver.

use async_trait::async_trait;
use std::path::PathBuf;

use crate::database::error::DbError;
use crate::database::methods::{
    ConnectionEndpoint, ConnectionResolver, ResolvedConnection, ConnectionMethod as ConnectionMethodConfig,
};

/// Local file connection resolver.
///
/// This resolver provides direct file access for file-based databases
/// like SQLite. Use this for local development or embedded databases.
///
/// # Example
///
/// ```rust,ignore
/// let resolver = LocalFileResolver {
///     path: PathBuf::from("/data/mydb.db"),
///     read_only: true,
/// };
///
/// let resolved = resolver.resolve().await?;
/// assert!(matches!(resolved.endpoint, ConnectionEndpoint::File { .. }));
/// ```
#[derive(Debug, Clone)]
pub struct LocalFileResolver {
    /// Path to the database file
    pub path: PathBuf,
    /// Whether to open in read-only mode
    pub read_only: bool,
}

impl LocalFileResolver {
    /// Create a new local file resolver.
    pub fn new(path: impl Into<PathBuf>, read_only: bool) -> Self {
        Self {
            path: path.into(),
            read_only,
        }
    }

    /// Create from configuration.
    pub fn from_config(config: &ConnectionMethodConfig) -> Option<Self> {
        match config {
            ConnectionMethodConfig::LocalFile { path, read_only } => Some(Self {
                path: path.clone(),
                read_only: *read_only,
            }),
            _ => None,
        }
    }

    /// Validate the file path.
    ///
    /// Checks that:
    /// - The path is not empty
    /// - For read-write: parent directory exists or file exists
    /// - For read-only: file exists
    fn validate_path(&self) -> Result<(), DbError> {
        let path_str = self.path.to_string_lossy();

        if path_str.is_empty() {
            return Err(DbError::Config("Database path cannot be empty".to_string()));
        }

        // For read-only mode, the file must exist
        if self.read_only {
            if !self.path.exists() {
                return Err(DbError::Config(format!(
                    "Database file does not exist: {}",
                    path_str
                )));
            }
        } else {
            // For read-write mode, either the file exists or the parent directory exists
            if self.path.exists() {
                // File exists - OK
            } else if let Some(parent) = self.path.parent() {
                if !parent.exists() {
                    return Err(DbError::Config(format!(
                        "Parent directory does not exist: {}",
                        parent.display()
                    )));
                }
            } else {
                return Err(DbError::Config(format!(
                    "Invalid database path: {}",
                    path_str
                )));
            }
        }

        Ok(())
    }
}

#[async_trait]
impl ConnectionResolver for LocalFileResolver {
    async fn resolve(&self) -> Result<ResolvedConnection, DbError> {
        log::debug!(
            "Resolving local file connection to {} (read-only: {})",
            self.path.display(),
            self.read_only
        );

        // Validate the path
        self.validate_path()?;

        // Return the file endpoint
        Ok(ResolvedConnection::new(ConnectionEndpoint::File {
            path: self.path.clone(),
        }))
    }

    fn name(&self) -> String {
        let mode = if self.read_only { "read-only" } else { "read-write" };
        format!("Local File ({}, {})", self.path.display(), mode)
    }

    async fn is_available(&self) -> bool {
        // Check if path is valid
        self.validate_path().is_ok()
    }

    fn as_config(&self) -> Option<ConnectionMethodConfig> {
        Some(ConnectionMethodConfig::LocalFile {
            path: self.path.clone(),
            read_only: self.read_only,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::NamedTempFile;

    #[tokio::test]
    async fn test_local_file_resolver_resolve() {
        let temp_file = NamedTempFile::new().unwrap();
        let resolver = LocalFileResolver::new(temp_file.path(), true);

        let result = resolver.resolve().await.unwrap();
        assert!(matches!(result.endpoint, ConnectionEndpoint::File { .. }));
        assert!(result.cleanup.is_none());
    }

    #[tokio::test]
    async fn test_local_file_resolver_endpoint() {
        let temp_file = NamedTempFile::new().unwrap();
        let resolver = LocalFileResolver::new(temp_file.path(), false);

        let result = resolver.resolve().await.unwrap();
        match result.endpoint {
            ConnectionEndpoint::File { path } => {
                assert_eq!(path, temp_file.path());
            }
            _ => panic!("Expected File endpoint"),
        }
    }

    #[tokio::test]
    async fn test_local_file_resolver_name_readonly() {
        let resolver = LocalFileResolver::new("/tmp/test.db", true);
        assert!(resolver.name().contains("read-only"));
    }

    #[tokio::test]
    async fn test_local_file_resolver_name_readwrite() {
        let resolver = LocalFileResolver::new("/tmp/test.db", false);
        assert!(resolver.name().contains("read-write"));
    }

    #[tokio::test]
    async fn test_local_file_resolver_is_available_file_exists() {
        let temp_file = NamedTempFile::new().unwrap();
        let resolver = LocalFileResolver::new(temp_file.path(), true);
        assert!(resolver.is_available().await);
    }

    #[tokio::test]
    async fn test_local_file_resolver_is_available_file_not_exists_readonly() {
        let resolver = LocalFileResolver::new("/nonexistent/path/test.db", true);
        assert!(!resolver.is_available().await);
    }

    #[tokio::test]
    async fn test_local_file_resolver_is_available_parent_exists() {
        let temp_dir = tempfile::tempdir().unwrap();
        let new_file = temp_dir.path().join("new.db");
        let resolver = LocalFileResolver::new(new_file, false);
        assert!(resolver.is_available().await);
    }

    #[tokio::test]
    async fn test_local_file_resolver_from_config() {
        let config = ConnectionMethodConfig::LocalFile {
            path: PathBuf::from("/tmp/test.db"),
            read_only: true,
        };

        let resolver = LocalFileResolver::from_config(&config).unwrap();
        assert_eq!(resolver.path, PathBuf::from("/tmp/test.db"));
        assert_eq!(resolver.read_only, true);
    }

    #[tokio::test]
    async fn test_local_file_resolver_from_config_wrong_type() {
        let config = ConnectionMethodConfig::DirectTcp {
            host: "localhost".to_string(),
            port: 5432,
        };

        assert!(LocalFileResolver::from_config(&config).is_none());
    }

    #[tokio::test]
    async fn test_local_file_resolver_as_config() {
        let resolver = LocalFileResolver::new("/tmp/test.db", true);
        let config = resolver.as_config().unwrap();

        match config {
            ConnectionMethodConfig::LocalFile { path, read_only } => {
                assert_eq!(path, PathBuf::from("/tmp/test.db"));
                assert_eq!(read_only, true);
            }
            _ => panic!("Expected LocalFile config"),
        }
    }

    #[tokio::test]
    #[should_panic(expected = "Database path cannot be empty")]
    async fn test_local_file_resolver_empty_path() {
        let resolver = LocalFileResolver::new("", true);
        resolver.resolve().await.unwrap();
    }

    #[tokio::test]
    async fn test_local_file_resolver_readonly_file_not_exists() {
        let resolver = LocalFileResolver::new("/nonexistent/test.db", true);
        assert!(resolver.resolve().await.is_err());
    }
}
