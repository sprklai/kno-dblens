//! Database provider implementations.

pub mod sqlite;

use super::config::ConnectionConfig;
use super::error::DbError;
use super::provider::{DatabaseProvider, DbResult};

/// Factory for creating database providers based on configuration.
pub struct ProviderFactory;

impl ProviderFactory {
    /// Create a new database provider from the given configuration.
    pub async fn create(config: ConnectionConfig) -> DbResult<Box<dyn DatabaseProvider>> {
        match config {
            ConnectionConfig::SQLite(ref _sqlite_config) => {
                let mut provider = sqlite::SQLiteProvider::new();
                provider.connect(config.clone()).await?;
                Ok(Box::new(provider))
            }
            ConnectionConfig::PostgreSQL(_) => Err(DbError::Unsupported(
                "PostgreSQL support not yet implemented".to_string(),
            )),
            ConnectionConfig::MySQL(_) => Err(DbError::Unsupported(
                "MySQL support not yet implemented".to_string(),
            )),
        }
    }
}
