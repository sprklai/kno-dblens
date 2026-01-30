//! Schema inference for MongoDB collections.
//!
//! MongoDB documents are schema-less, meaning each document in a collection
//! can have different fields and types. This module samples documents and
//! infers a probabilistic schema by analyzing:
//!
//! - Field presence (required vs optional)
//! - Field types (including multiple types for the same field)
//! - Array element types
//! - Embedded document structures
//!
//! # Inference Algorithm
//!
//! 1. Sample N documents from the collection (default: 100)
//! 2. For each document, traverse all fields recursively
//! 3. Track field occurrence counts and observed types
//! 4. Calculate type frequencies and optionality
//! 5. Build a `SchemaInference` structure representing the inferred schema

use std::collections::HashMap;

use bson::{Bson, Document};

use crate::database::metadata::{ArrayStats, BsonType, FieldMetadata, SchemaInference};

/// Default number of documents to sample for schema inference.
pub const DEFAULT_SAMPLE_SIZE: usize = 100;

/// Schema inferencer for MongoDB collections.
///
/// Analyzes sampled documents to build a probabilistic schema representation.
#[derive(Debug)]
pub struct SchemaInferencer {
    /// Collection name being analyzed
    collection_name: String,
    /// Number of documents analyzed
    document_count: usize,
    /// Field statistics: path -> (occurrence count, type counts)
    field_stats: HashMap<String, FieldStats>,
}

/// Statistics for a single field across sampled documents.
#[derive(Debug, Default)]
struct FieldStats {
    /// Number of documents where this field appears
    occurrence_count: usize,
    /// Count of each observed type
    type_counts: HashMap<BsonType, usize>,
    /// For array fields, stats about array elements
    array_stats: Option<ArrayElementStats>,
    /// Sample values collected
    sample_values: Vec<serde_json::Value>,
    /// Whether this field contains embedded documents
    has_embedded: bool,
    /// Nested field names (for embedded documents)
    nested_fields: Vec<String>,
}

/// Statistics about array elements.
#[derive(Debug, Default)]
struct ArrayElementStats {
    /// Count of each element type
    type_counts: HashMap<BsonType, usize>,
    /// Total elements seen across all arrays
    total_elements: usize,
    /// Number of arrays analyzed
    array_count: usize,
    /// Sum of array lengths (for average calculation)
    length_sum: usize,
    /// Minimum array length
    min_length: Option<usize>,
    /// Maximum array length
    max_length: Option<usize>,
}

impl SchemaInferencer {
    /// Create a new schema inferencer for a collection.
    pub fn new(collection_name: impl Into<String>) -> Self {
        Self {
            collection_name: collection_name.into(),
            document_count: 0,
            field_stats: HashMap::new(),
        }
    }

    /// Analyze a document and update field statistics.
    pub fn analyze_document(&mut self, doc: &Document) {
        self.document_count += 1;
        self.analyze_document_at_path(doc, "");
    }

    /// Analyze a document at a given path prefix.
    fn analyze_document_at_path(&mut self, doc: &Document, path_prefix: &str) {
        for (key, value) in doc {
            let path = if path_prefix.is_empty() {
                key.clone()
            } else {
                format!("{}.{}", path_prefix, key)
            };

            self.analyze_value(&path, key, value);
        }
    }

    /// Analyze a BSON value and update statistics.
    fn analyze_value(&mut self, path: &str, _key: &str, value: &Bson) {
        let bson_type = bson_to_type(value);
        let stats = self.field_stats.entry(path.to_string()).or_default();
        stats.occurrence_count += 1;
        *stats.type_counts.entry(bson_type.clone()).or_insert(0) += 1;

        // Collect sample values (limited)
        if stats.sample_values.len() < 5 {
            if let Some(json_val) = bson_to_json_value(value) {
                stats.sample_values.push(json_val);
            }
        }

        match value {
            Bson::Document(doc) => {
                stats.has_embedded = true;
                // Collect nested field names
                for nested_key in doc.keys() {
                    let nested_path = format!("{}.{}", path, nested_key);
                    if !stats.nested_fields.contains(&nested_path) {
                        stats.nested_fields.push(nested_path.clone());
                    }
                }
                // Recursively analyze nested document
                self.analyze_document_at_path(doc, path);
            }
            Bson::Array(arr) => {
                let array_stats = stats.array_stats.get_or_insert_with(ArrayElementStats::default);
                array_stats.array_count += 1;
                array_stats.length_sum += arr.len();
                array_stats.total_elements += arr.len();

                // Track min/max lengths
                let len = arr.len();
                array_stats.min_length = Some(
                    array_stats.min_length.map_or(len, |min| min.min(len))
                );
                array_stats.max_length = Some(
                    array_stats.max_length.map_or(len, |max| max.max(len))
                );

                // Analyze element types
                for elem in arr {
                    let elem_type = bson_to_type(elem);
                    *array_stats.type_counts.entry(elem_type).or_insert(0) += 1;
                }
            }
            _ => {}
        }
    }

    /// Build the final schema inference result.
    pub fn build_schema(&self) -> SchemaInference {
        let documents_sampled = self.document_count;
        let confidence_score = calculate_confidence(documents_sampled);
        let is_consistent = self.check_consistency();

        SchemaInference {
            documents_sampled,
            confidence_score,
            is_consistent,
            document_types: Vec::new(), // Can be extended for polymorphic detection
        }
    }

    /// Build field metadata for all fields.
    pub fn build_field_metadata(&self) -> Vec<FieldMetadata> {
        let mut fields = Vec::new();

        // Collect top-level fields only (no dots in name)
        for (path, stats) in &self.field_stats {
            if !path.contains('.') {
                let field = self.build_single_field(path, stats);
                fields.push(field);
            }
        }

        // Sort fields by name for consistent output
        fields.sort_by(|a, b| a.name.cmp(&b.name));
        fields
    }

    /// Build metadata for a single field.
    fn build_single_field(&self, name: &str, stats: &FieldStats) -> FieldMetadata {
        let data_types: Vec<BsonType> = stats.type_counts.keys().cloned().collect();
        let presence_percentage = if self.document_count > 0 {
            (stats.occurrence_count as f64 / self.document_count as f64) * 100.0
        } else {
            0.0
        };

        let is_array = stats.array_stats.is_some();

        let array_stats = stats.array_stats.as_ref().map(|as_| {
            let avg_length = if as_.array_count > 0 {
                as_.length_sum as f64 / as_.array_count as f64
            } else {
                0.0
            };

            ArrayStats {
                min_length: as_.min_length.unwrap_or(0),
                max_length: as_.max_length.unwrap_or(0),
                avg_length,
                element_types: as_.type_counts.keys().cloned().collect(),
            }
        });

        FieldMetadata {
            name: name.to_string(),
            collection_name: self.collection_name.clone(),
            data_types,
            presence_percentage,
            is_indexed: false, // Will be populated separately from index info
            index_types: Vec::new(),
            is_array,
            array_stats,
            is_embedded_document: stats.has_embedded,
            nested_fields: if stats.nested_fields.is_empty() {
                None
            } else {
                Some(stats.nested_fields.clone())
            },
            sample_values: stats.sample_values.clone(),
            is_reference: false, // Will be populated by relationship detector
            reference_target: None,
        }
    }

    /// Check if the collection has a consistent schema.
    fn check_consistency(&self) -> bool {
        // A schema is "consistent" if most fields appear in most documents
        if self.document_count == 0 {
            return true;
        }

        let threshold = 0.8; // 80% presence = consistent
        let total_fields = self.field_stats.len();
        if total_fields == 0 {
            return true;
        }

        let consistent_fields = self.field_stats.values()
            .filter(|stats| {
                (stats.occurrence_count as f64 / self.document_count as f64) >= threshold
            })
            .count();

        (consistent_fields as f64 / total_fields as f64) >= 0.5
    }

    /// Get the number of documents analyzed.
    pub fn document_count(&self) -> usize {
        self.document_count
    }
}

impl Default for SchemaInferencer {
    fn default() -> Self {
        Self::new("")
    }
}

/// Convert a BSON value to our BsonType enum.
fn bson_to_type(value: &Bson) -> BsonType {
    match value {
        Bson::Double(_) => BsonType::Double,
        Bson::String(_) => BsonType::String,
        Bson::Document(_) => BsonType::Object,
        Bson::Array(_) => BsonType::Array,
        Bson::Binary(_) => BsonType::BinData,
        Bson::ObjectId(_) => BsonType::ObjectId,
        Bson::Boolean(_) => BsonType::Bool,
        Bson::DateTime(_) => BsonType::Date,
        Bson::Null => BsonType::Null,
        Bson::RegularExpression(_) => BsonType::Regex,
        Bson::JavaScriptCode(_) => BsonType::JavaScript,
        Bson::JavaScriptCodeWithScope(_) => BsonType::JavaScript,
        Bson::Int32(_) => BsonType::Int32,
        Bson::Int64(_) => BsonType::Int64,
        Bson::Timestamp(_) => BsonType::Timestamp,
        Bson::Decimal128(_) => BsonType::Decimal128,
        Bson::MinKey => BsonType::MinKey,
        Bson::MaxKey => BsonType::MaxKey,
        Bson::Undefined => BsonType::Undefined,
        Bson::DbPointer(_) => BsonType::ObjectId, // Deprecated, treat as ObjectId
        Bson::Symbol(_) => BsonType::String, // Deprecated, treat as String
    }
}

/// Convert a BSON value to a JSON value for sample storage.
fn bson_to_json_value(value: &Bson) -> Option<serde_json::Value> {
    match value {
        Bson::String(s) => Some(serde_json::Value::String(s.clone())),
        Bson::Int32(n) => Some(serde_json::Value::Number((*n).into())),
        Bson::Int64(n) => Some(serde_json::Value::Number((*n).into())),
        Bson::Double(n) => serde_json::Number::from_f64(*n).map(serde_json::Value::Number),
        Bson::Boolean(b) => Some(serde_json::Value::Bool(*b)),
        Bson::ObjectId(id) => Some(serde_json::Value::String(id.to_string())),
        Bson::Null => Some(serde_json::Value::Null),
        _ => None, // Skip complex types for samples
    }
}

/// Calculate confidence score based on sample size.
///
/// Higher sample sizes give more confidence in the inferred schema.
fn calculate_confidence(sample_size: usize) -> f64 {
    // Simple logarithmic confidence scaling
    // 10 docs = ~50%, 100 docs = ~75%, 1000 docs = ~90%
    if sample_size == 0 {
        return 0.0;
    }
    let base_confidence = 0.5;
    let max_additional = 0.45;
    let log_factor = (sample_size as f64).ln() / 10.0_f64.ln();

    (base_confidence + max_additional * (1.0 - 1.0 / (1.0 + log_factor))).min(0.95)
}

#[cfg(test)]
mod tests {
    use super::*;
    use bson::doc;

    #[test]
    fn test_simple_document() {
        let mut inferencer = SchemaInferencer::new("test_collection");

        inferencer.analyze_document(&doc! {
            "name": "Alice",
            "age": 30,
            "active": true
        });

        let schema = inferencer.build_schema();
        let fields = inferencer.build_field_metadata();

        assert_eq!(schema.documents_sampled, 1);
        assert_eq!(fields.len(), 3);

        let name_field = fields.iter().find(|f| f.name == "name").unwrap();
        assert!(name_field.data_types.contains(&BsonType::String));
        assert_eq!(name_field.presence_percentage, 100.0);
    }

    #[test]
    fn test_optional_fields() {
        let mut inferencer = SchemaInferencer::new("test_collection");

        inferencer.analyze_document(&doc! { "name": "Alice", "age": 30 });
        inferencer.analyze_document(&doc! { "name": "Bob" });

        let fields = inferencer.build_field_metadata();

        let name_field = fields.iter().find(|f| f.name == "name").unwrap();
        assert_eq!(name_field.presence_percentage, 100.0);

        let age_field = fields.iter().find(|f| f.name == "age").unwrap();
        assert_eq!(age_field.presence_percentage, 50.0);
    }

    #[test]
    fn test_multiple_types() {
        let mut inferencer = SchemaInferencer::new("test_collection");

        inferencer.analyze_document(&doc! { "value": 42 });
        inferencer.analyze_document(&doc! { "value": "forty-two" });

        let fields = inferencer.build_field_metadata();

        let value_field = fields.iter().find(|f| f.name == "value").unwrap();
        assert!(value_field.data_types.contains(&BsonType::Int32));
        assert!(value_field.data_types.contains(&BsonType::String));
    }

    #[test]
    fn test_array_field() {
        let mut inferencer = SchemaInferencer::new("test_collection");

        inferencer.analyze_document(&doc! { "tags": ["a", "b", "c"] });
        inferencer.analyze_document(&doc! { "tags": ["x"] });

        let fields = inferencer.build_field_metadata();

        let tags_field = fields.iter().find(|f| f.name == "tags").unwrap();
        assert!(tags_field.is_array);
        assert!(tags_field.data_types.contains(&BsonType::Array));

        let array_stats = tags_field.array_stats.as_ref().unwrap();
        assert_eq!(array_stats.min_length, 1);
        assert_eq!(array_stats.max_length, 3);
        assert!(array_stats.element_types.contains(&BsonType::String));
    }

    #[test]
    fn test_nested_document() {
        let mut inferencer = SchemaInferencer::new("test_collection");

        inferencer.analyze_document(&doc! {
            "user": {
                "name": "Alice",
                "email": "alice@example.com"
            }
        });

        let fields = inferencer.build_field_metadata();

        let user_field = fields.iter().find(|f| f.name == "user").unwrap();
        assert!(user_field.data_types.contains(&BsonType::Object));
        assert!(user_field.is_embedded_document);
    }

    #[test]
    fn test_confidence_scaling() {
        assert!(calculate_confidence(1) < calculate_confidence(10));
        assert!(calculate_confidence(10) < calculate_confidence(100));
        assert!(calculate_confidence(100) < calculate_confidence(1000));
        assert!(calculate_confidence(10000) <= 0.95);
        assert_eq!(calculate_confidence(0), 0.0);
    }

    #[test]
    fn test_bson_type_conversion() {
        assert_eq!(bson_to_type(&Bson::String("test".into())), BsonType::String);
        assert_eq!(bson_to_type(&Bson::Int32(42)), BsonType::Int32);
        assert_eq!(bson_to_type(&Bson::Int64(42)), BsonType::Int64);
        assert_eq!(bson_to_type(&Bson::Double(3.14)), BsonType::Double);
        assert_eq!(bson_to_type(&Bson::Boolean(true)), BsonType::Bool);
        assert_eq!(bson_to_type(&Bson::Null), BsonType::Null);
        assert_eq!(bson_to_type(&Bson::Array(vec![])), BsonType::Array);
        assert_eq!(bson_to_type(&Bson::Document(doc! {})), BsonType::Object);
    }

    #[test]
    fn test_empty_schema() {
        let inferencer = SchemaInferencer::new("test_collection");
        let schema = inferencer.build_schema();

        assert_eq!(schema.documents_sampled, 0);
        assert!(schema.is_consistent);
    }
}
