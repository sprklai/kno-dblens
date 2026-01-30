//! Database provider implementations.

pub mod mongodb;
pub mod mysql;
pub mod postgresql;
pub mod sqlite;

use std::sync::Arc;

use super::config::ConnectionConfig;
use super::provider::{DatabaseProvider, DbResult};

/// Factory for creating database providers based on configuration.
pub struct ProviderFactory;

impl ProviderFactory {
    /// Create a new database provider from the given configuration.
    pub async fn create(config: ConnectionConfig) -> DbResult<Arc<dyn DatabaseProvider>> {
        match config {
            ConnectionConfig::SQLite(ref _sqlite_config) => {
                let mut provider = sqlite::SQLiteProvider::new();
                provider.connect(config.clone()).await?;
                Ok(Arc::new(provider))
            }
            ConnectionConfig::PostgreSQL(ref _pg_config) => {
                let mut provider = postgresql::PostgreSQLProvider::new();
                provider.connect(config.clone()).await?;
                Ok(Arc::new(provider))
            }
            ConnectionConfig::MySQL(ref _mysql_config) => {
                let mut provider = mysql::MySQLProvider::new();
                provider.connect(config.clone()).await?;
                Ok(Arc::new(provider))
            }
            ConnectionConfig::MongoDB(ref _mongo_config) => {
                let mut provider = mongodb::MongoDBProvider::new();
                provider.connect(config.clone()).await?;
                Ok(Arc::new(provider))
            }
        }
    }
}
