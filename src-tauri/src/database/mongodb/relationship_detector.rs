//! Relationship detection for MongoDB collections.
//!
//! MongoDB doesn't have formal foreign key constraints like relational databases.
//! Instead, relationships are established through:
//!
//! 1. **Manual references**: ObjectId fields that reference documents in other collections
//! 2. **DBRefs**: Explicit reference format `{ $ref: "collection", $id: ObjectId(...) }`
//! 3. **Embedded documents**: Nested documents that represent related data
//!
//! This module analyzes documents to detect these relationship patterns.

use std::collections::{HashMap, HashSet};

use bson::{Bson, Document};

use crate::database::metadata::{
    Cardinality, DocumentRelationshipMetadata, DocumentRelationshipType,
    EmbeddedRelationship, EmbeddedStructure,
};

/// Relationship detector for MongoDB collections.
///
/// Analyzes sampled documents to detect relationships between collections.
#[derive(Debug, Default)]
pub struct RelationshipDetector {
    /// Known collection names in the database
    known_collections: HashSet<String>,
    /// Detected relationships: source_collection -> relationships
    relationships: HashMap<String, Vec<DetectedRelationship>>,
    /// Field patterns that suggest references (e.g., "user_id", "userId", "author")
    reference_patterns: Vec<String>,
}

/// A detected relationship before it's finalized.
#[derive(Debug, Clone)]
struct DetectedRelationship {
    /// Field path in the source document
    field_path: String,
    /// Type of relationship detected
    relationship_type: DocumentRelationshipType,
    /// Target collection (if determined)
    target_collection: Option<String>,
    /// Number of documents with this field
    occurrence_count: usize,
    /// For embedded relationships, additional stats
    embedded_structure: Option<EmbeddedStructure>,
    /// Sum of array lengths for average calculation
    array_length_sum: usize,
    /// Count of arrays (for avg calculation)
    array_count: usize,
}

impl RelationshipDetector {
    /// Create a new relationship detector.
    pub fn new() -> Self {
        Self {
            known_collections: HashSet::new(),
            relationships: HashMap::new(),
            reference_patterns: default_reference_patterns(),
        }
    }

    /// Set the known collection names in the database.
    ///
    /// This helps identify which ObjectId fields might reference other collections.
    pub fn set_known_collections(&mut self, collections: impl IntoIterator<Item = String>) {
        self.known_collections = collections.into_iter().collect();
    }

    /// Add custom reference patterns.
    ///
    /// Reference patterns are field name suffixes/patterns that suggest
    /// the field contains a reference to another collection.
    pub fn add_reference_patterns(&mut self, patterns: impl IntoIterator<Item = String>) {
        self.reference_patterns.extend(patterns);
    }

    /// Analyze a document for relationships.
    ///
    /// # Arguments
    ///
    /// * `collection` - The source collection name
    /// * `doc` - The document to analyze
    pub fn analyze_document(&mut self, collection: &str, doc: &Document) {
        self.analyze_document_at_path(collection, doc, "");
    }

    /// Analyze a document at a given path.
    fn analyze_document_at_path(&mut self, collection: &str, doc: &Document, path_prefix: &str) {
        for (key, value) in doc {
            let path = if path_prefix.is_empty() {
                key.clone()
            } else {
                format!("{}.{}", path_prefix, key)
            };

            self.analyze_value(collection, &path, key, value);
        }
    }

    /// Analyze a single value for relationship patterns.
    fn analyze_value(&mut self, collection: &str, path: &str, key: &str, value: &Bson) {
        match value {
            Bson::ObjectId(_) => {
                // Potential manual reference
                if let Some(target) = self.infer_target_collection(key) {
                    self.record_relationship(
                        collection,
                        path,
                        DocumentRelationshipType::ManualReference,
                        Some(target),
                        None,
                    );
                }
            }
            Bson::Document(doc) => {
                // Check for DBRef pattern
                if is_dbref(doc) {
                    if let Some(target) = doc.get_str("$ref").ok() {
                        self.record_relationship(
                            collection,
                            path,
                            DocumentRelationshipType::DbRef,
                            Some(target.to_string()),
                            None,
                        );
                    }
                } else {
                    // Embedded document
                    self.record_relationship(
                        collection,
                        path,
                        DocumentRelationshipType::Embedded,
                        None,
                        Some((EmbeddedStructure::Single, 1)),
                    );
                    // Recursively analyze nested document
                    self.analyze_document_at_path(collection, doc, path);
                }
            }
            Bson::Array(arr) => {
                // Check if array contains ObjectIds (array of references)
                let has_object_ids = arr.iter().any(|v| matches!(v, Bson::ObjectId(_)));
                let has_documents = arr.iter().any(|v| matches!(v, Bson::Document(_)));

                if has_object_ids {
                    if let Some(target) = self.infer_target_collection(key) {
                        self.record_relationship(
                            collection,
                            path,
                            DocumentRelationshipType::ArrayReference,
                            Some(target),
                            None,
                        );
                    }
                } else if has_documents {
                    // Array of embedded documents
                    self.record_relationship(
                        collection,
                        path,
                        DocumentRelationshipType::Embedded,
                        None,
                        Some((EmbeddedStructure::Array, arr.len())),
                    );

                    // Analyze first document to understand structure
                    if let Some(Bson::Document(first_doc)) = arr.first() {
                        self.analyze_document_at_path(collection, first_doc, path);
                    }
                }
            }
            _ => {}
        }
    }

    /// Record a detected relationship.
    fn record_relationship(
        &mut self,
        collection: &str,
        path: &str,
        rel_type: DocumentRelationshipType,
        target: Option<String>,
        embedded_info: Option<(EmbeddedStructure, usize)>,
    ) {
        let relationships = self.relationships.entry(collection.to_string()).or_default();

        // Check if we already have this relationship
        if let Some(existing) = relationships
            .iter_mut()
            .find(|r| r.field_path == path && r.relationship_type == rel_type)
        {
            existing.occurrence_count += 1;
            if let Some((structure, count)) = embedded_info {
                existing.embedded_structure = Some(structure);
                if structure == EmbeddedStructure::Array {
                    existing.array_length_sum += count;
                    existing.array_count += 1;
                }
            }
        } else {
            let (embedded_structure, array_length_sum, array_count) = match embedded_info {
                Some((structure, count)) => {
                    let (sum, cnt) = if structure == EmbeddedStructure::Array {
                        (count, 1)
                    } else {
                        (0, 0)
                    };
                    (Some(structure), sum, cnt)
                }
                None => (None, 0, 0),
            };

            relationships.push(DetectedRelationship {
                field_path: path.to_string(),
                relationship_type: rel_type,
                target_collection: target,
                occurrence_count: 1,
                embedded_structure,
                array_length_sum,
                array_count,
            });
        }
    }

    /// Infer target collection from field name.
    fn infer_target_collection(&self, field_name: &str) -> Option<String> {
        let normalized = field_name.to_lowercase();

        // Check for common patterns
        for pattern in &self.reference_patterns {
            if normalized.ends_with(pattern) {
                // Extract collection name: "user_id" -> "users", "authorId" -> "authors"
                let base = normalized.trim_end_matches(pattern);
                let base = base.trim_end_matches('_');

                // Try to pluralize and match known collections
                let candidates = vec![
                    format!("{}s", base),      // user -> users
                    format!("{}es", base),     // box -> boxes
                    base.to_string(),          // exact match
                ];

                for candidate in candidates {
                    if self.known_collections.contains(&candidate) {
                        return Some(candidate);
                    }
                }

                // If no match but pattern suggests reference, return best guess
                if !base.is_empty() {
                    return Some(format!("{}s", base));
                }
            }
        }

        // Check if field name itself matches a collection (singular form)
        let singular_candidates = vec![
            format!("{}s", normalized),
            format!("{}es", normalized),
            normalized.clone(),
        ];

        for candidate in singular_candidates {
            if self.known_collections.contains(&candidate) {
                return Some(candidate);
            }
        }

        None
    }

    /// Build the final relationship metadata for a collection.
    pub fn build_relationships(&self, collection: &str) -> Vec<DocumentRelationshipMetadata> {
        let Some(detected) = self.relationships.get(collection) else {
            return Vec::new();
        };

        detected
            .iter()
            .map(|rel| {
                let cardinality = infer_cardinality(&rel.relationship_type, rel.embedded_structure);
                let confidence = calculate_relationship_confidence(rel.occurrence_count);

                let embedded = if rel.relationship_type == DocumentRelationshipType::Embedded {
                    rel.embedded_structure.map(|structure| {
                        let avg_count = if rel.array_count > 0 {
                            Some(rel.array_length_sum as f64 / rel.array_count as f64)
                        } else {
                            None
                        };
                        EmbeddedRelationship {
                            structure,
                            avg_embedded_count: avg_count,
                        }
                    })
                } else {
                    None
                };

                DocumentRelationshipMetadata {
                    from_collection: collection.to_string(),
                    to_collection: rel.target_collection.clone().unwrap_or_default(),
                    relationship_type: rel.relationship_type,
                    field_path: rel.field_path.clone(),
                    confidence,
                    cardinality,
                    embedded,
                }
            })
            .collect()
    }

    /// Get all detected relationships across all collections.
    pub fn build_all_relationships(&self) -> Vec<DocumentRelationshipMetadata> {
        self.relationships
            .keys()
            .flat_map(|col| self.build_relationships(col))
            .collect()
    }
}

/// Check if a document is a DBRef.
fn is_dbref(doc: &Document) -> bool {
    doc.contains_key("$ref") && doc.contains_key("$id")
}

/// Get default reference patterns.
fn default_reference_patterns() -> Vec<String> {
    vec![
        "id".to_string(),
        "_id".to_string(),
        "Id".to_string(),
        "ID".to_string(),
        "ref".to_string(),
        "Ref".to_string(),
    ]
}

/// Infer cardinality from relationship type.
fn infer_cardinality(
    rel_type: &DocumentRelationshipType,
    embedded_structure: Option<EmbeddedStructure>,
) -> Cardinality {
    match rel_type {
        DocumentRelationshipType::ManualReference => Cardinality::ManyToOne,
        DocumentRelationshipType::DbRef => Cardinality::ManyToOne,
        DocumentRelationshipType::ArrayReference => Cardinality::ManyToMany,
        DocumentRelationshipType::Embedded => match embedded_structure {
            Some(EmbeddedStructure::Single) => Cardinality::OneToOne,
            Some(EmbeddedStructure::Array) => Cardinality::OneToMany,
            None => Cardinality::OneToOne,
        },
    }
}

/// Calculate confidence based on occurrence count.
fn calculate_relationship_confidence(count: usize) -> f64 {
    // More occurrences = higher confidence
    let base = 0.5;
    let max_additional = 0.45;
    let factor = (count as f64).ln() / 5.0_f64.ln();

    (base + max_additional * (1.0 - 1.0 / (1.0 + factor))).min(0.95)
}

#[cfg(test)]
mod tests {
    use super::*;
    use bson::{doc, oid::ObjectId};

    #[test]
    fn test_manual_reference_detection() {
        let mut detector = RelationshipDetector::new();
        detector.set_known_collections(vec!["users".to_string()]);

        detector.analyze_document("posts", &doc! {
            "title": "Hello",
            "user_id": ObjectId::new()
        });

        let relationships = detector.build_relationships("posts");

        assert_eq!(relationships.len(), 1);
        assert_eq!(relationships[0].field_path, "user_id");
        assert_eq!(relationships[0].to_collection, "users");
        assert!(matches!(
            relationships[0].relationship_type,
            DocumentRelationshipType::ManualReference
        ));
    }

    #[test]
    fn test_dbref_detection() {
        let mut detector = RelationshipDetector::new();

        detector.analyze_document("posts", &doc! {
            "author": {
                "$ref": "users",
                "$id": ObjectId::new()
            }
        });

        let relationships = detector.build_relationships("posts");

        assert_eq!(relationships.len(), 1);
        assert!(matches!(
            relationships[0].relationship_type,
            DocumentRelationshipType::DbRef
        ));
        assert_eq!(relationships[0].to_collection, "users");
    }

    #[test]
    fn test_embedded_document_detection() {
        let mut detector = RelationshipDetector::new();

        detector.analyze_document("users", &doc! {
            "profile": {
                "bio": "Hello",
                "website": "example.com"
            }
        });

        let relationships = detector.build_relationships("users");

        // Should detect embedded relationship
        let embedded = relationships.iter().find(|r| r.field_path == "profile");
        assert!(embedded.is_some());
        assert!(matches!(
            embedded.unwrap().relationship_type,
            DocumentRelationshipType::Embedded
        ));
    }

    #[test]
    fn test_embedded_array_detection() {
        let mut detector = RelationshipDetector::new();

        detector.analyze_document("posts", &doc! {
            "comments": [
                { "text": "Great!", "author": "Alice" },
                { "text": "Thanks!", "author": "Bob" }
            ]
        });

        let relationships = detector.build_relationships("posts");

        let embedded = relationships.iter().find(|r| r.field_path == "comments");
        assert!(embedded.is_some());

        let emb = embedded.unwrap();
        assert!(matches!(emb.relationship_type, DocumentRelationshipType::Embedded));
        assert!(emb.embedded.is_some());
        if let Some(ref emb_info) = emb.embedded {
            assert!(matches!(emb_info.structure, EmbeddedStructure::Array));
        }
    }

    #[test]
    fn test_array_of_references() {
        let mut detector = RelationshipDetector::new();
        detector.set_known_collections(vec!["tags".to_string()]);

        // Note: field name uses singular "_id" suffix for pattern matching
        detector.analyze_document("posts", &doc! {
            "tag_id": [ObjectId::new(), ObjectId::new()]
        });

        let relationships = detector.build_relationships("posts");

        assert!(!relationships.is_empty());
        let tag_rel = relationships.iter().find(|r| r.field_path == "tag_id");
        assert!(tag_rel.is_some());
        assert!(matches!(
            tag_rel.unwrap().relationship_type,
            DocumentRelationshipType::ArrayReference
        ));
    }

    #[test]
    fn test_confidence_increases_with_occurrences() {
        let mut detector = RelationshipDetector::new();
        detector.set_known_collections(vec!["users".to_string()]);

        // Analyze multiple documents
        for _ in 0..10 {
            detector.analyze_document("posts", &doc! {
                "user_id": ObjectId::new()
            });
        }

        let relationships = detector.build_relationships("posts");

        assert!(!relationships.is_empty());
        assert!(relationships[0].confidence > 0.5);
    }
}
