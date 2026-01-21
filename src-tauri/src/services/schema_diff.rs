//! Schema diff service.
//!
//! This module provides detailed difference computation between schema snapshots
//! to track schema evolution and changes.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

use crate::database::metadata::*;
use crate::services::schema_snapshot::{SchemaSnapshot, EnrichedTableMetadata};

/// Detailed difference between two schema snapshots.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaDiff {
    /// Tables that were added
    pub added_tables: Vec<String>,
    /// Tables that were removed
    pub removed_tables: Vec<String>,
    /// Tables that were modified
    pub modified_tables: Vec<TableDiff>,
    /// Tables that remained unchanged
    pub unchanged_tables: Vec<String>,
}

/// Detailed difference for a single table.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TableDiff {
    /// Table name
    pub table_name: String,
    /// Columns that were added
    pub added_columns: Vec<ColumnMetadata>,
    /// Columns that were removed
    pub removed_columns: Vec<ColumnMetadata>,
    /// Columns that were modified
    pub modified_columns: Vec<ColumnChange>,
    /// Indexes that were added
    pub added_indexes: Vec<IndexMetadata>,
    /// Indexes that were removed
    pub removed_indexes: Vec<IndexMetadata>,
    /// Constraints that were added
    pub added_constraints: Vec<ConstraintMetadata>,
    /// Constraints that were removed
    pub removed_constraints: Vec<ConstraintMetadata>,
}

/// Details of a column modification.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColumnChange {
    /// Column name
    pub column_name: String,
    /// Old data type
    pub old_type: String,
    /// New data type
    pub new_type: String,
    /// Whether nullability changed
    pub nullability_changed: bool,
    /// Old nullable value
    pub old_nullable: bool,
    /// New nullable value
    pub new_nullable: bool,
    /// Whether default value changed
    pub default_changed: bool,
    /// Old default value
    pub old_default: Option<String>,
    /// New default value
    pub new_default: Option<String>,
}

/// Service for computing schema diffs.
pub struct DiffService;

impl DiffService {
    /// Compute the difference between two schema snapshots.
    pub fn compute_diff(old: &SchemaSnapshot, new: &SchemaSnapshot) -> SchemaDiff {
        let old_tables: HashMap<String, &EnrichedTableMetadata> = old
            .tables
            .iter()
            .map(|t| (t.metadata.name.clone(), t))
            .collect();

        let new_tables: HashMap<String, &EnrichedTableMetadata> = new
            .tables
            .iter()
            .map(|t| (t.metadata.name.clone(), t))
            .collect();

        let old_table_names: HashSet<String> = old_tables.keys().cloned().collect();
        let new_table_names: HashSet<String> = new_tables.keys().cloned().collect();

        // Find added tables
        let mut added_tables: Vec<String> = new_table_names
            .difference(&old_table_names)
            .cloned()
            .collect();
        added_tables.sort();

        // Find removed tables
        let mut removed_tables: Vec<String> = old_table_names
            .difference(&new_table_names)
            .cloned()
            .collect();
        removed_tables.sort();

        // Find common tables (potentially modified or unchanged)
        let common_tables: HashSet<String> = old_table_names
            .intersection(&new_table_names)
            .cloned()
            .collect();

        let mut modified_tables = Vec::new();
        let mut unchanged_tables = Vec::new();

        for table_name in common_tables {
            let old_table = old_tables.get(&table_name).unwrap();
            let new_table = new_tables.get(&table_name).unwrap();

            let table_diff = Self::compute_table_diff(old_table, new_table);

            // Check if table actually changed
            if Self::is_table_diff_empty(&table_diff) {
                unchanged_tables.push(table_name);
            } else {
                modified_tables.push(table_diff);
            }
        }

        unchanged_tables.sort();
        modified_tables.sort_by(|a, b| a.table_name.cmp(&b.table_name));

        SchemaDiff {
            added_tables,
            removed_tables,
            modified_tables,
            unchanged_tables,
        }
    }

    /// Compute the difference for a single table.
    pub fn compute_table_diff(
        old: &EnrichedTableMetadata,
        new: &EnrichedTableMetadata,
    ) -> TableDiff {
        let old_columns: HashMap<String, &ColumnMetadata> = old
            .columns
            .iter()
            .map(|c| (c.metadata.name.clone(), &c.metadata))
            .collect();

        let new_columns: HashMap<String, &ColumnMetadata> = new
            .columns
            .iter()
            .map(|c| (c.metadata.name.clone(), &c.metadata))
            .collect();

        let old_column_names: HashSet<String> = old_columns.keys().cloned().collect();
        let new_column_names: HashSet<String> = new_columns.keys().cloned().collect();

        // Added columns
        let added_columns: Vec<ColumnMetadata> = new_column_names
            .difference(&old_column_names)
            .filter_map(|name| new_columns.get(name).map(|c| (*c).clone()))
            .collect();

        // Removed columns
        let removed_columns: Vec<ColumnMetadata> = old_column_names
            .difference(&new_column_names)
            .filter_map(|name| old_columns.get(name).map(|c| (*c).clone()))
            .collect();

        // Modified columns
        let common_columns: HashSet<String> = old_column_names
            .intersection(&new_column_names)
            .cloned()
            .collect();

        let mut modified_columns = Vec::new();
        for col_name in common_columns {
            let old_col = old_columns.get(&col_name).unwrap();
            let new_col = new_columns.get(&col_name).unwrap();

            if let Some(change) = Self::compute_column_change(old_col, new_col) {
                modified_columns.push(change);
            }
        }

        // Indexes
        let old_indexes: HashMap<String, &IndexMetadata> = old
            .indexes
            .iter()
            .map(|idx| (idx.name.clone(), idx))
            .collect();

        let new_indexes: HashMap<String, &IndexMetadata> = new
            .indexes
            .iter()
            .map(|idx| (idx.name.clone(), idx))
            .collect();

        let old_index_names: HashSet<String> = old_indexes.keys().cloned().collect();
        let new_index_names: HashSet<String> = new_indexes.keys().cloned().collect();

        let added_indexes: Vec<IndexMetadata> = new_index_names
            .difference(&old_index_names)
            .filter_map(|name| new_indexes.get(name).map(|idx| (*idx).clone()))
            .collect();

        let removed_indexes: Vec<IndexMetadata> = old_index_names
            .difference(&new_index_names)
            .filter_map(|name| old_indexes.get(name).map(|idx| (*idx).clone()))
            .collect();

        // Constraints
        let old_constraints: HashMap<String, &ConstraintMetadata> = old
            .constraints
            .iter()
            .map(|c| (c.name.clone(), c))
            .collect();

        let new_constraints: HashMap<String, &ConstraintMetadata> = new
            .constraints
            .iter()
            .map(|c| (c.name.clone(), c))
            .collect();

        let old_constraint_names: HashSet<String> = old_constraints.keys().cloned().collect();
        let new_constraint_names: HashSet<String> = new_constraints.keys().cloned().collect();

        let added_constraints: Vec<ConstraintMetadata> = new_constraint_names
            .difference(&old_constraint_names)
            .filter_map(|name| new_constraints.get(name).map(|c| (*c).clone()))
            .collect();

        let removed_constraints: Vec<ConstraintMetadata> = old_constraint_names
            .difference(&new_constraint_names)
            .filter_map(|name| old_constraints.get(name).map(|c| (*c).clone()))
            .collect();

        TableDiff {
            table_name: old.metadata.name.clone(),
            added_columns,
            removed_columns,
            modified_columns,
            added_indexes,
            removed_indexes,
            added_constraints,
            removed_constraints,
        }
    }

    /// Compute changes for a single column.
    fn compute_column_change(
        old: &ColumnMetadata,
        new: &ColumnMetadata,
    ) -> Option<ColumnChange> {
        let type_changed = old.data_type != new.data_type;
        let nullability_changed = old.is_nullable != new.is_nullable;
        let default_changed = old.default_value != new.default_value;

        if type_changed || nullability_changed || default_changed {
            Some(ColumnChange {
                column_name: old.name.clone(),
                old_type: old.data_type.clone(),
                new_type: new.data_type.clone(),
                nullability_changed,
                old_nullable: old.is_nullable,
                new_nullable: new.is_nullable,
                default_changed,
                old_default: old.default_value.clone(),
                new_default: new.default_value.clone(),
            })
        } else {
            None
        }
    }

    /// Check if a table diff is empty (no changes).
    fn is_table_diff_empty(diff: &TableDiff) -> bool {
        diff.added_columns.is_empty()
            && diff.removed_columns.is_empty()
            && diff.modified_columns.is_empty()
            && diff.added_indexes.is_empty()
            && diff.removed_indexes.is_empty()
            && diff.added_constraints.is_empty()
            && diff.removed_constraints.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::schema_snapshot::*;

    fn create_test_column(name: &str, data_type: &str, nullable: bool) -> ColumnMetadata {
        ColumnMetadata {
            name: name.to_string(),
            table_name: "test".to_string(),
            data_type: data_type.to_string(),
            is_nullable: nullable,
            is_primary_key: false,
            default_value: None,
            comment: None,
            ordinal_position: 0,
        }
    }

    #[test]
    fn test_column_change_detection() {
        let old_col = create_test_column("email", "TEXT", false);
        let new_col = create_test_column("email", "VARCHAR(255)", false);

        let change = DiffService::compute_column_change(&old_col, &new_col);
        assert!(change.is_some());

        let change = change.unwrap();
        assert_eq!(change.old_type, "TEXT");
        assert_eq!(change.new_type, "VARCHAR(255)");
    }

    #[test]
    fn test_nullability_change_detection() {
        let old_col = create_test_column("email", "TEXT", false);
        let new_col = create_test_column("email", "TEXT", true);

        let change = DiffService::compute_column_change(&old_col, &new_col);
        assert!(change.is_some());

        let change = change.unwrap();
        assert!(change.nullability_changed);
        assert!(!change.old_nullable);
        assert!(change.new_nullable);
    }

    #[test]
    fn test_no_change() {
        let old_col = create_test_column("email", "TEXT", false);
        let new_col = create_test_column("email", "TEXT", false);

        let change = DiffService::compute_column_change(&old_col, &new_col);
        assert!(change.is_none());
    }
}
