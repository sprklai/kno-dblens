//! Schema introspection service.
//!
//! This module provides semantic analysis of database schemas through
//! pattern-based inference of table roles, column semantics, and relationships.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use crate::database::metadata::*;
use crate::database::provider::{DatabaseProvider, DbResult};
use crate::services::schema_snapshot::*;

#[cfg(test)]
use crate::database::config::ConnectionConfig;

/// Configuration for the introspection service.
#[derive(Debug, Clone)]
pub struct IntrospectionConfig {
    /// Minimum confidence threshold for inferred relationships (0.0 - 1.0)
    pub min_confidence_threshold: f32,
    /// Maximum distinct values for a column to be considered an enum
    pub max_enum_distinct_values: i64,
    /// Maximum row count for a table to be considered a config table
    pub max_config_table_rows: i64,
}

impl Default for IntrospectionConfig {
    fn default() -> Self {
        Self {
            min_confidence_threshold: 0.7,
            max_enum_distinct_values: 20,
            max_config_table_rows: 100,
        }
    }
}

/// Service for analyzing database schemas and inferring semantic meaning.
pub struct IntrospectionService {
    provider: Arc<dyn DatabaseProvider>,
    config: IntrospectionConfig,
}

impl IntrospectionService {
    /// Create a new introspection service.
    pub fn new(provider: Arc<dyn DatabaseProvider>) -> Self {
        Self {
            provider,
            config: IntrospectionConfig::default(),
        }
    }

    /// Create a new introspection service with custom configuration.
    pub fn with_config(provider: Arc<dyn DatabaseProvider>, config: IntrospectionConfig) -> Self {
        Self { provider, config }
    }

    /// Analyze the entire schema and produce an enriched snapshot.
    pub async fn analyze_schema(&self) -> DbResult<SchemaSnapshot> {
        let database_type = self.provider.provider_type();

        // Get base metadata
        let tables = self.provider.get_tables().await?;
        let mut all_relationships = self.provider.get_relationships().await?;

        // Enrich each table
        let mut enriched_tables = Vec::new();
        for table in tables {
            if !matches!(table.table_type, TableType::Table) {
                // Skip views for now
                continue;
            }

            let enriched = self.enrich_table(&table).await?;
            enriched_tables.push(enriched);
        }

        // Infer implicit relationships
        let implicit_relationships = self.infer_implicit_relationships(&enriched_tables).await?;
        all_relationships.extend(implicit_relationships);

        // Detect naming conventions
        let naming_convention = self.detect_naming_conventions(&enriched_tables);

        // Detect schema patterns
        let patterns_detected = self.detect_schema_patterns(&enriched_tables);

        Ok(SchemaSnapshot {
            database_type,
            tables: enriched_tables,
            relationships: all_relationships,
            naming_convention,
            patterns_detected,
            created_at: chrono::Utc::now().to_rfc3339(),
        })
    }

    /// Enrich a single table with inferred metadata.
    async fn enrich_table(&self, table: &TableMetadata) -> DbResult<EnrichedTableMetadata> {
        // Get table details
        let columns = self.provider.get_columns(&table.name).await?;
        let constraints = self.provider.get_constraints(&table.name).await?;
        let indexes = self.provider.get_indexes(&table.name).await?;
        let stats = self.provider.get_table_stats(&table.name).await.ok();

        // Identify foreign key columns
        let fk_columns: HashSet<String> = constraints
            .iter()
            .filter(|c| c.constraint_type == ConstraintType::ForeignKey)
            .flat_map(|c| c.columns.clone())
            .collect();

        // Enrich columns
        let mut enriched_columns = Vec::new();
        for column in columns {
            let semantic_type = self.infer_column_semantic_type(&column, &fk_columns);
            let is_foreign_key = fk_columns.contains(&column.name);

            let column_stats = self
                .provider
                .get_column_stats(&table.name, &column.name)
                .await
                .ok();

            enriched_columns.push(EnrichedColumnMetadata {
                metadata: column,
                semantic_type,
                is_foreign_key,
                stats: column_stats,
            });
        }

        // Infer table role
        let role = self.infer_table_role(table, &enriched_columns, &constraints, stats.as_ref());

        Ok(EnrichedTableMetadata {
            metadata: table.clone(),
            role,
            columns: enriched_columns,
            constraints,
            indexes,
            stats,
        })
    }

    /// Infer the semantic type of a column.
    fn infer_column_semantic_type(
        &self,
        column: &ColumnMetadata,
        fk_columns: &HashSet<String>,
    ) -> ColumnSemanticType {
        let name_lower = column.name.to_lowercase();

        // Primary key
        if column.is_primary_key {
            return ColumnSemanticType::PrimaryKey;
        }

        // Foreign key
        if fk_columns.contains(&column.name) {
            return ColumnSemanticType::ForeignKey;
        }

        // Timestamps
        if name_lower == "created_at" || name_lower == "createdat" || name_lower == "created_date" {
            return ColumnSemanticType::CreatedTimestamp;
        }
        if name_lower == "updated_at"
            || name_lower == "updatedat"
            || name_lower == "updated_date"
            || name_lower == "modified_at"
        {
            return ColumnSemanticType::UpdatedTimestamp;
        }
        if name_lower == "deleted_at" || name_lower == "deletedat" || name_lower == "deleted_date" {
            return ColumnSemanticType::DeletedTimestamp;
        }

        // Soft delete flags
        if name_lower == "is_deleted" || name_lower == "deleted" {
            return ColumnSemanticType::SoftDeleteFlag;
        }
        if name_lower == "is_active" || name_lower == "active" {
            return ColumnSemanticType::SoftDeleteFlag; // Inverted soft delete
        }

        // User tracking
        if name_lower.ends_with("_by") || name_lower.ends_with("_user_id") {
            if name_lower.contains("created")
                || name_lower.contains("updated")
                || name_lower.contains("deleted")
            {
                return ColumnSemanticType::UserTracking;
            }
        }

        // Status/enum columns (basic heuristic based on name)
        if name_lower == "status" || name_lower == "state" || name_lower == "type" {
            return ColumnSemanticType::StatusEnum;
        }

        ColumnSemanticType::Regular
    }

    /// Infer the role of a table based on its structure.
    fn infer_table_role(
        &self,
        table: &TableMetadata,
        columns: &[EnrichedColumnMetadata],
        constraints: &[ConstraintMetadata],
        stats: Option<&TableStats>,
    ) -> TableRole {
        let fk_count = constraints
            .iter()
            .filter(|c| c.constraint_type == ConstraintType::ForeignKey)
            .count();

        let has_created_at = columns
            .iter()
            .any(|c| c.semantic_type == ColumnSemanticType::CreatedTimestamp);
        let has_updated_at = columns
            .iter()
            .any(|c| c.semantic_type == ColumnSemanticType::UpdatedTimestamp);
        let has_user_tracking = columns
            .iter()
            .any(|c| c.semantic_type == ColumnSemanticType::UserTracking);

        // Junction table: exactly 2 FKs and few other columns
        if fk_count == 2 && columns.len() <= 4 {
            return TableRole::Junction;
        }

        // Audit table: has all timestamp fields and user tracking
        if has_created_at && has_updated_at && has_user_tracking {
            let name_lower = table.name.to_lowercase();
            if name_lower.contains("audit") || name_lower.contains("log") {
                return TableRole::Audit;
            }
        }

        // Config table: low row count, no timestamps, often has key/value pattern
        if let Some(stats) = stats {
            if stats.row_count < self.config.max_config_table_rows && !has_created_at {
                let name_lower = table.name.to_lowercase();
                if name_lower.contains("config") || name_lower.contains("setting") {
                    return TableRole::Configuration;
                }
                // Check for key/value pattern
                let has_key_column = columns
                    .iter()
                    .any(|c| c.metadata.name.to_lowercase() == "key");
                let has_value_column = columns
                    .iter()
                    .any(|c| c.metadata.name.to_lowercase() == "value");
                if has_key_column && has_value_column {
                    return TableRole::Configuration;
                }
            }
        }

        // Transactional table: has timestamps
        if has_created_at || has_updated_at {
            return TableRole::Transactional;
        }

        TableRole::Unknown
    }

    /// Infer implicit relationships based on naming patterns.
    async fn infer_implicit_relationships(
        &self,
        tables: &[EnrichedTableMetadata],
    ) -> DbResult<Vec<RelationshipMetadata>> {
        let mut relationships = Vec::new();

        // Build a map of table names for quick lookup
        let table_map: HashMap<String, &EnrichedTableMetadata> = tables
            .iter()
            .map(|t| (t.metadata.name.clone(), t))
            .collect();

        for table in tables {
            for column in &table.columns {
                // Skip if already a foreign key
                if column.is_foreign_key {
                    continue;
                }

                // Pattern: {singular_table_name}_id -> {plural_table_name}.id
                let col_name = &column.metadata.name;
                if col_name.ends_with("_id") {
                    let potential_table_name = &col_name[..col_name.len() - 3]; // Remove "_id"

                    // Try to find matching table (try both singular and plural forms)
                    let target_table = self.find_matching_table(&table_map, potential_table_name);

                    if let Some(target) = target_table {
                        // Verify target has a primary key column named "id"
                        let has_id_pk = target.columns.iter().any(|c| {
                            c.metadata.name == "id"
                                && c.semantic_type == ColumnSemanticType::PrimaryKey
                        });

                        if has_id_pk {
                            // Calculate confidence score
                            let confidence = self.calculate_relationship_confidence(
                                &column.metadata,
                                &target.metadata,
                            );

                            if confidence >= self.config.min_confidence_threshold {
                                relationships.push(RelationshipMetadata {
                                    id: format!(
                                        "{}_{}_{}_{}_inferred",
                                        table.metadata.name, col_name, target.metadata.name, "id"
                                    ),
                                    from_table: table.metadata.name.clone(),
                                    from_column: col_name.clone(),
                                    to_table: target.metadata.name.clone(),
                                    to_column: "id".to_string(),
                                    is_explicit: false,
                                    relationship_type: RelationshipType::ManyToOne,
                                    confidence: Some(confidence),
                                });
                            }
                        }
                    }
                }
            }
        }

        Ok(relationships)
    }

    /// Find a matching table by trying different name variations.
    fn find_matching_table<'a>(
        &self,
        table_map: &'a HashMap<String, &'a EnrichedTableMetadata>,
        name: &str,
    ) -> Option<&'a EnrichedTableMetadata> {
        // Try exact match
        if let Some(table) = table_map.get(name) {
            return Some(table);
        }

        // Try plural form (simple heuristic)
        let plural = format!("{}s", name);
        if let Some(table) = table_map.get(&plural) {
            return Some(table);
        }

        // Try removing 's' (if name ends with 's')
        if name.ends_with('s') {
            let singular = &name[..name.len() - 1];
            if let Some(table) = table_map.get(singular) {
                return Some(table);
            }
        }

        None
    }

    /// Calculate confidence score for an inferred relationship.
    fn calculate_relationship_confidence(
        &self,
        from_column: &ColumnMetadata,
        to_table: &TableMetadata,
    ) -> f32 {
        let mut confidence: f32 = 0.8; // Base confidence for pattern match

        // Boost if column name exactly matches table name + "_id"
        let expected_name = format!("{}_id", to_table.name.trim_end_matches('s'));
        if from_column.name == expected_name {
            confidence += 0.1;
        }

        // Boost if data types are compatible (both INTEGER for SQLite)
        if from_column.data_type.to_uppercase().contains("INT") {
            confidence += 0.05;
        }

        // Cap at 0.95 for inferred relationships (never 1.0)
        confidence.min(0.95)
    }

    /// Detect naming conventions across the schema.
    fn detect_naming_conventions(&self, tables: &[EnrichedTableMetadata]) -> NamingConvention {
        let case_style = self.detect_case_style(tables);
        let table_plurality = self.detect_table_plurality(tables);
        let timestamp_pattern = self.detect_timestamp_pattern(tables);

        NamingConvention {
            case_style,
            table_plurality,
            timestamp_pattern,
        }
    }

    /// Detect the predominant case style.
    fn detect_case_style(&self, tables: &[EnrichedTableMetadata]) -> CaseStyle {
        let mut snake_case_count = 0;
        let mut camel_case_count = 0;
        let mut pascal_case_count = 0;

        for table in tables {
            let name = &table.metadata.name;
            if name.contains('_') {
                snake_case_count += 1;
            } else if name.chars().next().unwrap().is_lowercase() {
                camel_case_count += 1;
            } else {
                pascal_case_count += 1;
            }
        }

        let total = tables.len();
        if snake_case_count as f32 / total as f32 > 0.7 {
            CaseStyle::SnakeCase
        } else if camel_case_count as f32 / total as f32 > 0.7 {
            CaseStyle::CamelCase
        } else if pascal_case_count as f32 / total as f32 > 0.7 {
            CaseStyle::PascalCase
        } else {
            CaseStyle::Mixed
        }
    }

    /// Detect whether tables are named in plural or singular.
    fn detect_table_plurality(&self, tables: &[EnrichedTableMetadata]) -> TablePlurality {
        let mut plural_count = 0;
        let mut singular_count = 0;

        for table in tables {
            let name = &table.metadata.name;
            if name.ends_with('s') {
                plural_count += 1;
            } else {
                singular_count += 1;
            }
        }

        let total = tables.len();
        if plural_count as f32 / total as f32 > 0.7 {
            TablePlurality::Plural
        } else if singular_count as f32 / total as f32 > 0.7 {
            TablePlurality::Singular
        } else {
            TablePlurality::Mixed
        }
    }

    /// Detect the predominant timestamp naming pattern.
    fn detect_timestamp_pattern(&self, tables: &[EnrichedTableMetadata]) -> TimestampPattern {
        let mut at_count = 0;
        let mut date_count = 0;
        let mut time_count = 0;

        for table in tables {
            for column in &table.columns {
                let name = column.metadata.name.to_lowercase();
                if name.ends_with("_at") {
                    at_count += 1;
                } else if name.ends_with("_date") {
                    date_count += 1;
                } else if name.ends_with("_time") {
                    time_count += 1;
                }
            }
        }

        let total = at_count + date_count + time_count;
        if total == 0 {
            return TimestampPattern::Mixed;
        }

        if at_count as f32 / total as f32 > 0.7 {
            TimestampPattern::SuffixAt
        } else if date_count as f32 / total as f32 > 0.7 {
            TimestampPattern::SuffixDate
        } else if time_count as f32 / total as f32 > 0.7 {
            TimestampPattern::SuffixTime
        } else {
            TimestampPattern::Mixed
        }
    }

    /// Detect common schema patterns.
    fn detect_schema_patterns(&self, tables: &[EnrichedTableMetadata]) -> Vec<SchemaPattern> {
        let mut patterns = Vec::new();

        let mut has_soft_deletes = false;
        let mut has_timestamps = false;
        let mut has_user_tracking = false;
        let mut has_versioning = false;

        for table in tables {
            for column in &table.columns {
                match column.semantic_type {
                    ColumnSemanticType::DeletedTimestamp | ColumnSemanticType::SoftDeleteFlag => {
                        has_soft_deletes = true;
                    }
                    ColumnSemanticType::CreatedTimestamp | ColumnSemanticType::UpdatedTimestamp => {
                        has_timestamps = true;
                    }
                    ColumnSemanticType::UserTracking => {
                        has_user_tracking = true;
                    }
                    _ => {}
                }

                // Check for versioning
                let name_lower = column.metadata.name.to_lowercase();
                if name_lower == "version" || name_lower == "revision" {
                    has_versioning = true;
                }
            }
        }

        if has_soft_deletes {
            patterns.push(SchemaPattern::SoftDeletes);
        }
        if has_timestamps {
            patterns.push(SchemaPattern::Timestamps);
        }
        if has_user_tracking {
            patterns.push(SchemaPattern::UserTracking);
        }
        if has_versioning {
            patterns.push(SchemaPattern::Versioning);
        }

        patterns
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use async_trait::async_trait;
    use crate::database::metadata::*;

    fn create_test_column(
        name: &str,
        data_type: &str,
        is_nullable: bool,
        is_pk: bool,
    ) -> ColumnMetadata {
        ColumnMetadata {
            name: name.to_string(),
            table_name: "test_table".to_string(),
            data_type: data_type.to_string(),
            is_nullable,
            is_primary_key: is_pk,
            default_value: None,
            comment: None,
            ordinal_position: 0,
        }
    }

    fn create_test_table_with_columns(name: &str, _columns: Vec<ColumnMetadata>) -> TableMetadata {
        TableMetadata {
            name: name.to_string(),
            schema: None,
            table_type: TableType::Table,
            comment: None,
            row_count: Some(100),
        }
    }

    fn create_test_constraint(
        name: &str,
        table_name: &str,
        constraint_type: ConstraintType,
        columns: Vec<String>,
    ) -> ConstraintMetadata {
        ConstraintMetadata {
            name: name.to_string(),
            table_name: table_name.to_string(),
            constraint_type,
            columns,
            referenced_table: None,
            referenced_columns: None,
        }
    }

    #[test]
    fn test_column_semantic_type_inference_primary_key() {
        let _config = IntrospectionConfig::default();
        let fk_columns: HashSet<String> = HashSet::new();

        // Mock provider for testing
        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test primary key detection
        let pk_column = create_test_column("id", "INTEGER", false, true);
        let semantic_type = service.infer_column_semantic_type(&pk_column, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::PrimaryKey);
    }

    #[test]
    fn test_column_semantic_type_inference_timestamps() {
        let _config = IntrospectionConfig::default();
        let fk_columns: HashSet<String> = HashSet::new();

        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test created_at detection
        let created_at = create_test_column("created_at", "TIMESTAMP", false, false);
        let semantic_type = service.infer_column_semantic_type(&created_at, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::CreatedTimestamp);

        // Test updated_at detection
        let updated_at = create_test_column("updated_at", "TIMESTAMP", true, false);
        let semantic_type = service.infer_column_semantic_type(&updated_at, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::UpdatedTimestamp);

        // Test deleted_at detection
        let deleted_at = create_test_column("deleted_at", "TIMESTAMP", true, false);
        let semantic_type = service.infer_column_semantic_type(&deleted_at, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::DeletedTimestamp);
    }

    #[test]
    fn test_column_semantic_type_inference_soft_delete() {
        let fk_columns: HashSet<String> = HashSet::new();

        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test is_deleted detection
        let is_deleted = create_test_column("is_deleted", "BOOLEAN", true, false);
        let semantic_type = service.infer_column_semantic_type(&is_deleted, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::SoftDeleteFlag);

        // Test active detection (inverted soft delete)
        let active = create_test_column("is_active", "BOOLEAN", false, false);
        let semantic_type = service.infer_column_semantic_type(&active, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::SoftDeleteFlag);
    }

    #[test]
    fn test_column_semantic_type_inference_user_tracking() {
        let fk_columns: HashSet<String> = HashSet::new();

        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test created_by detection
        let created_by = create_test_column("created_by", "INTEGER", true, false);
        let semantic_type = service.infer_column_semantic_type(&created_by, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::UserTracking);

        // Test updated_by detection
        let updated_by = create_test_column("updated_by", "INTEGER", true, false);
        let semantic_type = service.infer_column_semantic_type(&updated_by, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::UserTracking);
    }

    #[test]
    fn test_column_semantic_type_inference_status_enum() {
        let fk_columns: HashSet<String> = HashSet::new();

        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test status detection
        let status = create_test_column("status", "VARCHAR", false, false);
        let semantic_type = service.infer_column_semantic_type(&status, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::StatusEnum);

        // Test type detection
        let type_col = create_test_column("type", "VARCHAR", false, false);
        let semantic_type = service.infer_column_semantic_type(&type_col, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::StatusEnum);

        // Test regular column (no special type)
        let regular = create_test_column("name", "VARCHAR", false, false);
        let semantic_type = service.infer_column_semantic_type(&regular, &fk_columns);
        assert_eq!(semantic_type, ColumnSemanticType::Regular);
    }

    #[test]
    fn test_table_role_inference_junction() {
        let _fk_columns: HashSet<String> = HashSet::new();

        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Create a junction table with 2 FKs and few columns
        let table = create_test_table_with_columns(
            "user_roles",
            vec![
                create_test_column("user_id", "INTEGER", false, true),
                create_test_column("role_id", "INTEGER", false, false),
            ],
        );

        let constraints = vec![
            create_test_constraint(
                "fk_user",
                "user_roles",
                ConstraintType::ForeignKey,
                vec!["user_id".to_string()],
            ),
            create_test_constraint(
                "fk_role",
                "user_roles",
                ConstraintType::ForeignKey,
                vec!["role_id".to_string()],
            ),
        ];

        let enriched_columns: Vec<EnrichedColumnMetadata> = vec![
            EnrichedColumnMetadata {
                metadata: create_test_column("user_id", "INTEGER", false, true),
                semantic_type: ColumnSemanticType::ForeignKey,
                is_foreign_key: true,
                stats: None,
            },
            EnrichedColumnMetadata {
                metadata: create_test_column("role_id", "INTEGER", false, false),
                semantic_type: ColumnSemanticType::ForeignKey,
                is_foreign_key: true,
                stats: None,
            },
        ];

        let stats = TableStats {
            table_name: "user_roles".to_string(),
            row_count: 100,
            size_bytes: Some(1024),
            last_modified: None,
        };

        let role = service.infer_table_role(&table, &enriched_columns, &constraints, Some(&stats));

        // Junction table: exactly 2 FKs and few columns
        assert_eq!(role, TableRole::Junction);
    }

    #[test]
    fn test_table_role_inference_transactional() {
        let _fk_columns: HashSet<String> = HashSet::new();

        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Create a transactional table with timestamps
        let table = create_test_table_with_columns(
            "users",
            vec![
                create_test_column("id", "INTEGER", false, true),
                create_test_column("name", "VARCHAR", false, false),
                create_test_column("created_at", "TIMESTAMP", false, false),
                create_test_column("updated_at", "TIMESTAMP", true, false),
            ],
        );

        let constraints = vec![];

        let enriched_columns: Vec<EnrichedColumnMetadata> = vec![
            EnrichedColumnMetadata {
                metadata: create_test_column("id", "INTEGER", false, true),
                semantic_type: ColumnSemanticType::PrimaryKey,
                is_foreign_key: false,
                stats: None,
            },
            EnrichedColumnMetadata {
                metadata: create_test_column("name", "VARCHAR", false, false),
                semantic_type: ColumnSemanticType::Regular,
                is_foreign_key: false,
                stats: None,
            },
            EnrichedColumnMetadata {
                metadata: create_test_column("created_at", "TIMESTAMP", false, false),
                semantic_type: ColumnSemanticType::CreatedTimestamp,
                is_foreign_key: false,
                stats: None,
            },
            EnrichedColumnMetadata {
                metadata: create_test_column("updated_at", "TIMESTAMP", true, false),
                semantic_type: ColumnSemanticType::UpdatedTimestamp,
                is_foreign_key: false,
                stats: None,
            },
        ];

        let stats = TableStats {
            table_name: "users".to_string(),
            row_count: 1000,
            size_bytes: Some(10240),
            last_modified: None,
        };

        let role =
            service.infer_table_role(&table, &enriched_columns, &constraints, Some(&stats));

        // Transactional table: has timestamps
        assert_eq!(role, TableRole::Transactional);
    }

    #[test]
    fn test_table_role_inference_configuration() {
        let _fk_columns: HashSet<String> = HashSet::new();

        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Create a config table with low row count and no timestamps
        let table = create_test_table_with_columns(
            "app_settings",
            vec![
                create_test_column("id", "INTEGER", false, true),
                create_test_column("key", "VARCHAR", false, false),
                create_test_column("value", "TEXT", true, false),
            ],
        );

        let constraints = vec![];

        let enriched_columns: Vec<EnrichedColumnMetadata> = vec![
            EnrichedColumnMetadata {
                metadata: create_test_column("id", "INTEGER", false, true),
                semantic_type: ColumnSemanticType::PrimaryKey,
                is_foreign_key: false,
                stats: None,
            },
            EnrichedColumnMetadata {
                metadata: create_test_column("key", "VARCHAR", false, false),
                semantic_type: ColumnSemanticType::Regular,
                is_foreign_key: false,
                stats: None,
            },
            EnrichedColumnMetadata {
                metadata: create_test_column("value", "TEXT", true, false),
                semantic_type: ColumnSemanticType::Regular,
                is_foreign_key: false,
                stats: None,
            },
        ];

        let stats = TableStats {
            table_name: "app_settings".to_string(),
            row_count: 50, // Low row count
            size_bytes: Some(512),
            last_modified: None,
        };

        let role =
            service.infer_table_role(&table, &enriched_columns, &constraints, Some(&stats));

        // Config table: low row count, no timestamps, has key/value pattern
        assert_eq!(role, TableRole::Configuration);
    }

    #[test]
    fn test_case_style_detection() {
        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test snake_case detection
        let snake_tables = vec![
            EnrichedTableMetadata {
                metadata: TableMetadata {
                    name: "user_profiles".to_string(),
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
            },
            EnrichedTableMetadata {
                metadata: TableMetadata {
                    name: "order_items".to_string(),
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
            },
        ];

        let case_style = service.detect_case_style(&snake_tables);
        assert_eq!(case_style, CaseStyle::SnakeCase);
    }

    #[test]
    fn test_table_plurality_detection() {
        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test plural detection
        let plural_tables = vec![
            EnrichedTableMetadata {
                metadata: TableMetadata {
                    name: "users".to_string(),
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
            },
            EnrichedTableMetadata {
                metadata: TableMetadata {
                    name: "orders".to_string(),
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
            },
            EnrichedTableMetadata {
                metadata: TableMetadata {
                    name: "products".to_string(),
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
            },
        ];

        let plurality = service.detect_table_plurality(&plural_tables);
        assert_eq!(plurality, TablePlurality::Plural);
    }

    #[test]
    fn test_timestamp_pattern_detection() {
        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test *_at pattern detection
        let at_tables = vec![EnrichedTableMetadata {
            metadata: TableMetadata {
                name: "users".to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: None,
                row_count: Some(100),
            },
            role: TableRole::Transactional,
            columns: vec![
                EnrichedColumnMetadata {
                    metadata: create_test_column("created_at", "TIMESTAMP", false, false),
                    semantic_type: ColumnSemanticType::CreatedTimestamp,
                    is_foreign_key: false,
                    stats: None,
                },
                EnrichedColumnMetadata {
                    metadata: create_test_column("updated_at", "TIMESTAMP", true, false),
                    semantic_type: ColumnSemanticType::UpdatedTimestamp,
                    is_foreign_key: false,
                    stats: None,
                },
            ],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        }];

        let pattern = service.detect_timestamp_pattern(&at_tables);
        assert_eq!(pattern, TimestampPattern::SuffixAt);
    }

    #[test]
    fn test_schema_pattern_detection() {
        struct MockProvider;
        #[async_trait]
        impl DatabaseProvider for MockProvider {
            async fn connect(&mut self, _config: ConnectionConfig) -> DbResult<()> {
                Ok(())
            }
            async fn disconnect(&mut self) -> DbResult<()> {
                Ok(())
            }
            async fn test_connection(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn is_read_only(&self) -> DbResult<bool> {
                Ok(true)
            }
            async fn get_tables(&self) -> DbResult<Vec<TableMetadata>> {
                Ok(vec![])
            }
            async fn get_columns(&self, _table: &str) -> DbResult<Vec<ColumnMetadata>> {
                Ok(vec![])
            }
            async fn get_constraints(&self, _table: &str) -> DbResult<Vec<ConstraintMetadata>> {
                Ok(vec![])
            }
            async fn get_indexes(&self, _table: &str) -> DbResult<Vec<IndexMetadata>> {
                Ok(vec![])
            }
            async fn get_relationships(&self) -> DbResult<Vec<RelationshipMetadata>> {
                Ok(vec![])
            }
            async fn get_table_stats(&self, table: &str) -> DbResult<TableStats> {
                Ok(TableStats {
                    table_name: table.to_string(),
                    row_count: 100,
                    size_bytes: Some(1024),
                    last_modified: None,
                })
            }
            async fn get_column_stats(
                &self,
                table: &str,
                column: &str,
            ) -> DbResult<ColumnStats> {
                Ok(ColumnStats {
                    table_name: table.to_string(),
                    column_name: column.to_string(),
                    null_count: 0,
                    distinct_count: Some(100),
                    min_value: None,
                    max_value: None,
                })
            }
            fn provider_type(&self) -> DatabaseType {
                DatabaseType::SQLite
            }
            async fn version(&self) -> DbResult<String> {
                Ok("3.40.0".to_string())
            }
            async fn query_table(
                &self,
                _table: &str,
                _limit: usize,
                _offset: usize,
            ) -> DbResult<TableData> {
                Ok(TableData {
                    columns: vec![],
                    rows: vec![],
                    total_count: 0,
                })
            }
        }

        let service = IntrospectionService::new(Arc::new(MockProvider));

        // Test pattern detection with soft deletes, timestamps, and user tracking
        let tables = vec![EnrichedTableMetadata {
            metadata: TableMetadata {
                name: "users".to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: None,
                row_count: Some(100),
            },
            role: TableRole::Transactional,
            columns: vec![
                EnrichedColumnMetadata {
                    metadata: create_test_column("id", "INTEGER", false, true),
                    semantic_type: ColumnSemanticType::PrimaryKey,
                    is_foreign_key: false,
                    stats: None,
                },
                EnrichedColumnMetadata {
                    metadata: create_test_column("created_at", "TIMESTAMP", false, false),
                    semantic_type: ColumnSemanticType::CreatedTimestamp,
                    is_foreign_key: false,
                    stats: None,
                },
                EnrichedColumnMetadata {
                    metadata: create_test_column("updated_at", "TIMESTAMP", true, false),
                    semantic_type: ColumnSemanticType::UpdatedTimestamp,
                    is_foreign_key: false,
                    stats: None,
                },
                EnrichedColumnMetadata {
                    metadata: create_test_column("deleted_at", "TIMESTAMP", true, false),
                    semantic_type: ColumnSemanticType::DeletedTimestamp,
                    is_foreign_key: false,
                    stats: None,
                },
                EnrichedColumnMetadata {
                    metadata: create_test_column("created_by", "INTEGER", true, false),
                    semantic_type: ColumnSemanticType::UserTracking,
                    is_foreign_key: false,
                    stats: None,
                },
            ],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        }];

        let patterns = service.detect_schema_patterns(&tables);

        assert!(patterns.contains(&SchemaPattern::SoftDeletes));
        assert!(patterns.contains(&SchemaPattern::Timestamps));
        assert!(patterns.contains(&SchemaPattern::UserTracking));
    }

    #[test]
    fn test_introspection_config_default() {
        let config = IntrospectionConfig::default();

        assert_eq!(config.min_confidence_threshold, 0.7);
        assert_eq!(config.max_enum_distinct_values, 20);
        assert_eq!(config.max_config_table_rows, 100);
    }
}
