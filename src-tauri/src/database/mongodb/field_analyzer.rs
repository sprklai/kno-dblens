//! Field analysis for MongoDB documents.
//!
//! This module provides utilities for analyzing individual fields in MongoDB
//! documents, including:
//!
//! - Field naming pattern detection (camelCase, snake_case, etc.)
//! - Special field identification (_id, timestamps, etc.)
//! - Value distribution analysis
//! - Sample value extraction

use std::collections::HashMap;

use bson::{Bson, Document};

/// Field analyzer for MongoDB documents.
///
/// Analyzes fields to detect patterns, special purposes, and extract statistics.
#[derive(Debug, Default)]
pub struct FieldAnalyzer {
    /// Statistics per field
    field_stats: HashMap<String, FieldAnalysisStats>,
}

/// Statistics for a single field.
#[derive(Debug, Default)]
struct FieldAnalysisStats {
    /// Sample values (limited to prevent memory bloat)
    sample_values: Vec<String>,
    /// Distinct value count (approximate for large sets)
    distinct_count: usize,
    /// Total values seen
    total_count: usize,
    /// Whether this appears to be an ID field
    is_likely_id: bool,
    /// Whether this appears to be a timestamp field
    is_likely_timestamp: bool,
    /// Whether this appears to be an email field
    is_likely_email: bool,
    /// Whether this appears to be a URL field
    is_likely_url: bool,
    /// Detected naming convention
    naming_convention: Option<NamingConvention>,
}

/// Naming conventions used in field names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum NamingConvention {
    /// camelCase
    CamelCase,
    /// snake_case
    SnakeCase,
    /// PascalCase
    PascalCase,
    /// SCREAMING_SNAKE_CASE
    ScreamingSnakeCase,
    /// kebab-case
    KebabCase,
    /// Unknown or mixed
    Unknown,
}

/// Maximum number of sample values to store per field.
const MAX_SAMPLE_VALUES: usize = 5;

/// Maximum distinct values to track (for memory efficiency).
const MAX_DISTINCT_TRACK: usize = 1000;

impl FieldAnalyzer {
    /// Create a new field analyzer.
    pub fn new() -> Self {
        Self::default()
    }

    /// Analyze a document and update field statistics.
    pub fn analyze_document(&mut self, doc: &Document) {
        self.analyze_document_at_path(doc, "");
    }

    /// Analyze a document at a given path.
    fn analyze_document_at_path(&mut self, doc: &Document, path_prefix: &str) {
        for (key, value) in doc {
            let path = if path_prefix.is_empty() {
                key.clone()
            } else {
                format!("{}.{}", path_prefix, key)
            };

            self.analyze_field(&path, key, value);

            // Recursively analyze nested documents
            if let Bson::Document(nested) = value {
                self.analyze_document_at_path(nested, &path);
            }
        }
    }

    /// Analyze a single field.
    fn analyze_field(&mut self, path: &str, key: &str, value: &Bson) {
        let stats = self.field_stats.entry(path.to_string()).or_default();

        stats.total_count += 1;

        // Detect naming convention (only on first encounter)
        if stats.naming_convention.is_none() {
            stats.naming_convention = Some(detect_naming_convention(key));
        }

        // Detect special field types
        if is_id_field_name(key) {
            stats.is_likely_id = true;
        }
        if is_timestamp_field_name(key) {
            stats.is_likely_timestamp = true;
        }

        // Analyze value
        if let Some(value_str) = value_to_sample_string(value) {
            // Track distinct values (with limit)
            if stats.distinct_count < MAX_DISTINCT_TRACK {
                stats.distinct_count += 1;
            }

            // Store sample values
            if stats.sample_values.len() < MAX_SAMPLE_VALUES {
                stats.sample_values.push(value_str.clone());
            }

            // Detect content patterns
            if is_email(&value_str) {
                stats.is_likely_email = true;
            }
            if is_url(&value_str) {
                stats.is_likely_url = true;
            }
        }
    }

    /// Get sample values for a field.
    pub fn get_sample_values(&self, path: &str) -> Vec<String> {
        self.field_stats
            .get(path)
            .map(|s| s.sample_values.clone())
            .unwrap_or_default()
    }

    /// Check if a field is likely an ID field.
    pub fn is_likely_id_field(&self, path: &str) -> bool {
        self.field_stats
            .get(path)
            .map(|s| s.is_likely_id)
            .unwrap_or(false)
    }

    /// Check if a field is likely a timestamp field.
    pub fn is_likely_timestamp_field(&self, path: &str) -> bool {
        self.field_stats
            .get(path)
            .map(|s| s.is_likely_timestamp)
            .unwrap_or(false)
    }

    /// Check if a field is likely an email field.
    pub fn is_likely_email_field(&self, path: &str) -> bool {
        self.field_stats
            .get(path)
            .map(|s| s.is_likely_email)
            .unwrap_or(false)
    }

    /// Check if a field is likely a URL field.
    pub fn is_likely_url_field(&self, path: &str) -> bool {
        self.field_stats
            .get(path)
            .map(|s| s.is_likely_url)
            .unwrap_or(false)
    }

    /// Get the naming convention used for a field.
    pub fn get_naming_convention(&self, path: &str) -> Option<NamingConvention> {
        self.field_stats.get(path).and_then(|s| s.naming_convention)
    }

    /// Get distinct value count for a field (approximate).
    pub fn get_distinct_count(&self, path: &str) -> usize {
        self.field_stats
            .get(path)
            .map(|s| s.distinct_count)
            .unwrap_or(0)
    }

    /// Detect the dominant naming convention across all fields.
    pub fn detect_dominant_naming_convention(&self) -> NamingConvention {
        let mut counts: HashMap<NamingConvention, usize> = HashMap::new();

        for stats in self.field_stats.values() {
            if let Some(conv) = stats.naming_convention {
                *counts.entry(conv).or_insert(0) += 1;
            }
        }

        counts
            .into_iter()
            .max_by_key(|(_, count)| *count)
            .map(|(conv, _)| conv)
            .unwrap_or(NamingConvention::Unknown)
    }

    /// Get all analyzed field paths.
    pub fn field_paths(&self) -> Vec<String> {
        self.field_stats.keys().cloned().collect()
    }
}

/// Detect the naming convention of a field name.
fn detect_naming_convention(name: &str) -> NamingConvention {
    if name.is_empty() {
        return NamingConvention::Unknown;
    }

    let has_underscore = name.contains('_');
    let has_hyphen = name.contains('-');
    let starts_uppercase = name.chars().next().map(|c| c.is_uppercase()).unwrap_or(false);
    let has_lowercase = name.chars().any(|c| c.is_lowercase());
    let has_uppercase = name.chars().any(|c| c.is_uppercase());
    let all_uppercase = name.chars().all(|c| !c.is_alphabetic() || c.is_uppercase());

    if has_hyphen {
        NamingConvention::KebabCase
    } else if has_underscore {
        if all_uppercase {
            NamingConvention::ScreamingSnakeCase
        } else {
            NamingConvention::SnakeCase
        }
    } else if starts_uppercase && has_lowercase {
        NamingConvention::PascalCase
    } else if has_uppercase && has_lowercase && !starts_uppercase {
        NamingConvention::CamelCase
    } else {
        NamingConvention::Unknown
    }
}

/// Check if a field name suggests it's an ID field.
fn is_id_field_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower == "_id"
        || lower == "id"
        || lower.ends_with("_id")
        || lower.ends_with("id")
        || lower.ends_with("_ref")
        || lower.ends_with("ref")
}

/// Check if a field name suggests it's a timestamp field.
fn is_timestamp_field_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.contains("date")
        || lower.contains("time")
        || lower.contains("created")
        || lower.contains("updated")
        || lower.contains("modified")
        || lower.contains("timestamp")
        || lower == "at"
        || lower.ends_with("_at")
        || lower.ends_with("At")
}

/// Convert a BSON value to a sample string representation.
fn value_to_sample_string(value: &Bson) -> Option<String> {
    match value {
        Bson::String(s) => Some(truncate_string(s, 100)),
        Bson::Int32(n) => Some(n.to_string()),
        Bson::Int64(n) => Some(n.to_string()),
        Bson::Double(n) => Some(n.to_string()),
        Bson::Boolean(b) => Some(b.to_string()),
        Bson::ObjectId(id) => Some(id.to_string()),
        Bson::DateTime(dt) => Some(dt.to_string()),
        Bson::Null => Some("null".to_string()),
        Bson::Array(arr) => Some(format!("[{} items]", arr.len())),
        Bson::Document(_) => Some("{...}".to_string()),
        _ => None,
    }
}

/// Truncate a string to a maximum length.
fn truncate_string(s: &str, max_len: usize) -> String {
    if s.len() <= max_len {
        s.to_string()
    } else {
        format!("{}...", &s[..max_len - 3])
    }
}

/// Check if a string looks like an email address.
fn is_email(s: &str) -> bool {
    s.contains('@') && s.contains('.') && s.len() > 5
}

/// Check if a string looks like a URL.
fn is_url(s: &str) -> bool {
    s.starts_with("http://") || s.starts_with("https://") || s.starts_with("www.")
}

#[cfg(test)]
mod tests {
    use super::*;
    use bson::{doc, oid::ObjectId};

    #[test]
    fn test_naming_convention_detection() {
        assert_eq!(detect_naming_convention("userName"), NamingConvention::CamelCase);
        assert_eq!(detect_naming_convention("user_name"), NamingConvention::SnakeCase);
        assert_eq!(detect_naming_convention("UserName"), NamingConvention::PascalCase);
        assert_eq!(detect_naming_convention("USER_NAME"), NamingConvention::ScreamingSnakeCase);
        assert_eq!(detect_naming_convention("user-name"), NamingConvention::KebabCase);
    }

    #[test]
    fn test_id_field_detection() {
        assert!(is_id_field_name("_id"));
        assert!(is_id_field_name("id"));
        assert!(is_id_field_name("user_id"));
        assert!(is_id_field_name("userId"));
        assert!(!is_id_field_name("name"));
    }

    #[test]
    fn test_timestamp_field_detection() {
        assert!(is_timestamp_field_name("created_at"));
        assert!(is_timestamp_field_name("createdAt"));
        assert!(is_timestamp_field_name("updated_date"));
        assert!(is_timestamp_field_name("timestamp"));
        assert!(!is_timestamp_field_name("name"));
    }

    #[test]
    fn test_email_detection() {
        assert!(is_email("user@example.com"));
        assert!(is_email("test.user@domain.co.uk"));
        assert!(!is_email("not an email"));
        assert!(!is_email("@"));
    }

    #[test]
    fn test_url_detection() {
        assert!(is_url("https://example.com"));
        assert!(is_url("http://test.com/path"));
        assert!(is_url("www.example.com"));
        assert!(!is_url("not a url"));
    }

    #[test]
    fn test_field_analysis() {
        let mut analyzer = FieldAnalyzer::new();

        analyzer.analyze_document(&doc! {
            "_id": ObjectId::new(),
            "user_name": "Alice",
            "email": "alice@example.com",
            "website": "https://alice.com",
            "created_at": bson::DateTime::now()
        });

        assert!(analyzer.is_likely_id_field("_id"));
        assert!(analyzer.is_likely_email_field("email"));
        assert!(analyzer.is_likely_url_field("website"));
        assert!(analyzer.is_likely_timestamp_field("created_at"));
    }

    #[test]
    fn test_sample_values() {
        let mut analyzer = FieldAnalyzer::new();

        for i in 0..10 {
            analyzer.analyze_document(&doc! {
                "count": i
            });
        }

        let samples = analyzer.get_sample_values("count");
        assert_eq!(samples.len(), MAX_SAMPLE_VALUES);
    }

    #[test]
    fn test_dominant_naming_convention() {
        let mut analyzer = FieldAnalyzer::new();

        analyzer.analyze_document(&doc! {
            "user_name": "Alice",
            "user_email": "alice@example.com",
            "user_age": 30,
            "mixedCase": "value"
        });

        assert_eq!(
            analyzer.detect_dominant_naming_convention(),
            NamingConvention::SnakeCase
        );
    }

    #[test]
    fn test_nested_document_analysis() {
        let mut analyzer = FieldAnalyzer::new();

        analyzer.analyze_document(&doc! {
            "user": {
                "profile": {
                    "firstName": "Alice",
                    "lastName": "Smith"
                }
            }
        });

        let paths = analyzer.field_paths();
        assert!(paths.contains(&"user".to_string()));
        assert!(paths.contains(&"user.profile".to_string()));
        assert!(paths.contains(&"user.profile.firstName".to_string()));
    }
}
