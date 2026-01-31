//! Database-agnostic terminology for AI prompts.
//!
//! This module provides terminology abstraction for different database paradigms,
//! enabling AI prompts to use appropriate terms (e.g., "Table" vs "Collection").
//!
//! # Example
//!
//! ```rust
//! use crate::ai::terminology::Terminology;
//! use crate::database::metadata::DatabaseParadigm;
//!
//! let t = Terminology::for_paradigm(DatabaseParadigm::Document);
//! assert_eq!(t.container(), "Collection");
//! assert_eq!(t.containers(), "Collections");
//! ```

use crate::database::metadata::DatabaseParadigm;

/// Terminology for a specific database paradigm.
///
/// Provides access to paradigm-appropriate terms for containers (tables/collections),
/// items (rows/documents), attributes (columns/fields), and references (foreign keys/references).
#[derive(Debug, Clone)]
pub struct Terminology {
    paradigm: DatabaseParadigm,
}

impl Terminology {
    /// Create terminology for a specific database paradigm.
    pub fn for_paradigm(paradigm: DatabaseParadigm) -> Self {
        Self { paradigm }
    }

    /// Get the paradigm this terminology is for.
    pub fn paradigm(&self) -> DatabaseParadigm {
        self.paradigm
    }

    // ========================================================================
    // Container terms (Table, Collection, Bucket, etc.)
    // ========================================================================

    /// Get the container term (singular): Table, Collection, Bucket, etc.
    pub fn container(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Table",
            DatabaseParadigm::Document => "Collection",
            DatabaseParadigm::KeyValue => "Bucket",
            DatabaseParadigm::Graph => "Graph",
            DatabaseParadigm::Search => "Index",
            DatabaseParadigm::TimeSeries => "Measurement",
        }
    }

    /// Get the container term (plural): Tables, Collections, Buckets, etc.
    pub fn containers(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Tables",
            DatabaseParadigm::Document => "Collections",
            DatabaseParadigm::KeyValue => "Buckets",
            DatabaseParadigm::Graph => "Graphs",
            DatabaseParadigm::Search => "Indexes",
            DatabaseParadigm::TimeSeries => "Measurements",
        }
    }

    // ========================================================================
    // Item terms (Row, Document, Entry, etc.)
    // ========================================================================

    /// Get the item term (singular): Row, Document, Entry, etc.
    pub fn item(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Row",
            DatabaseParadigm::Document => "Document",
            DatabaseParadigm::KeyValue => "Entry",
            DatabaseParadigm::Graph => "Node",
            DatabaseParadigm::Search => "Document",
            DatabaseParadigm::TimeSeries => "Point",
        }
    }

    /// Get the item term (plural): Rows, Documents, Entries, etc.
    pub fn items(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Rows",
            DatabaseParadigm::Document => "Documents",
            DatabaseParadigm::KeyValue => "Entries",
            DatabaseParadigm::Graph => "Nodes",
            DatabaseParadigm::Search => "Documents",
            DatabaseParadigm::TimeSeries => "Points",
        }
    }

    // ========================================================================
    // Attribute terms (Column, Field, Key, etc.)
    // ========================================================================

    /// Get the attribute term (singular): Column, Field, Key, etc.
    pub fn attribute(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Column",
            DatabaseParadigm::Document => "Field",
            DatabaseParadigm::KeyValue => "Key",
            DatabaseParadigm::Graph => "Property",
            DatabaseParadigm::Search => "Field",
            DatabaseParadigm::TimeSeries => "Field",
        }
    }

    /// Get the attribute term (plural): Columns, Fields, Keys, etc.
    pub fn attributes(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Columns",
            DatabaseParadigm::Document => "Fields",
            DatabaseParadigm::KeyValue => "Keys",
            DatabaseParadigm::Graph => "Properties",
            DatabaseParadigm::Search => "Fields",
            DatabaseParadigm::TimeSeries => "Fields",
        }
    }

    // ========================================================================
    // Reference terms (Foreign Key, Reference, Edge, etc.)
    // ========================================================================

    /// Get the reference term (singular): Foreign Key, Reference, Edge, etc.
    pub fn reference(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Foreign Key",
            DatabaseParadigm::Document => "Reference",
            DatabaseParadigm::KeyValue => "Link",
            DatabaseParadigm::Graph => "Edge",
            DatabaseParadigm::Search => "Alias",
            DatabaseParadigm::TimeSeries => "Tag",
        }
    }

    /// Get the reference term (plural): Foreign Keys, References, Edges, etc.
    pub fn references(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Foreign Keys",
            DatabaseParadigm::Document => "References",
            DatabaseParadigm::KeyValue => "Links",
            DatabaseParadigm::Graph => "Edges",
            DatabaseParadigm::Search => "Aliases",
            DatabaseParadigm::TimeSeries => "Tags",
        }
    }

    // ========================================================================
    // Constraint terms
    // ========================================================================

    /// Get the constraint term (singular): Constraint, Validation Rule, etc.
    pub fn constraint(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Constraint",
            DatabaseParadigm::Document => "Validation Rule",
            DatabaseParadigm::KeyValue => "Rule",
            DatabaseParadigm::Graph => "Constraint",
            DatabaseParadigm::Search => "Mapping Rule",
            DatabaseParadigm::TimeSeries => "Retention Policy",
        }
    }

    /// Get the constraint term (plural): Constraints, Validation Rules, etc.
    pub fn constraints(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Constraints",
            DatabaseParadigm::Document => "Validation Rules",
            DatabaseParadigm::KeyValue => "Rules",
            DatabaseParadigm::Graph => "Constraints",
            DatabaseParadigm::Search => "Mapping Rules",
            DatabaseParadigm::TimeSeries => "Retention Policies",
        }
    }

    // ========================================================================
    // Compound terms
    // ========================================================================

    /// Get the item count label: Row Count, Document Count, etc.
    pub fn item_count(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Row Count",
            DatabaseParadigm::Document => "Document Count",
            DatabaseParadigm::KeyValue => "Entry Count",
            DatabaseParadigm::Graph => "Node Count",
            DatabaseParadigm::Search => "Document Count",
            DatabaseParadigm::TimeSeries => "Point Count",
        }
    }

    // ========================================================================
    // Action verbs
    // ========================================================================

    /// Get the query action verb: Query, Find, Get, etc.
    pub fn query_verb(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Query",
            DatabaseParadigm::Document => "Find",
            DatabaseParadigm::KeyValue => "Get",
            DatabaseParadigm::Graph => "Match",
            DatabaseParadigm::Search => "Search",
            DatabaseParadigm::TimeSeries => "Select",
        }
    }

    /// Get the insert action verb: Insert, Create, Set, etc.
    pub fn insert_verb(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Insert",
            DatabaseParadigm::Document => "Insert",
            DatabaseParadigm::KeyValue => "Set",
            DatabaseParadigm::Graph => "Create",
            DatabaseParadigm::Search => "Index",
            DatabaseParadigm::TimeSeries => "Write",
        }
    }

    /// Get the delete action verb: Delete, Remove, etc.
    pub fn delete_verb(&self) -> &'static str {
        match self.paradigm {
            DatabaseParadigm::Relational => "Delete",
            DatabaseParadigm::Document => "Remove",
            DatabaseParadigm::KeyValue => "Delete",
            DatabaseParadigm::Graph => "Delete",
            DatabaseParadigm::Search => "Delete",
            DatabaseParadigm::TimeSeries => "Delete",
        }
    }

    // ========================================================================
    // Helper methods for prompt generation
    // ========================================================================

    /// Check if this is a relational paradigm.
    pub fn is_relational(&self) -> bool {
        self.paradigm == DatabaseParadigm::Relational
    }

    /// Check if this is a document paradigm.
    pub fn is_document(&self) -> bool {
        self.paradigm == DatabaseParadigm::Document
    }

    /// Format a section header for attributes in prompts.
    ///
    /// Returns something like "### Columns:" or "### Fields:"
    pub fn attribute_section_header(&self) -> String {
        format!("### {}:", self.attributes())
    }

    /// Format a section header for references in prompts.
    ///
    /// Returns something like "### Foreign Keys:" or "### References:"
    pub fn reference_section_header(&self) -> String {
        format!("### {}:", self.references())
    }
}

impl Default for Terminology {
    fn default() -> Self {
        Self::for_paradigm(DatabaseParadigm::Relational)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_relational_terminology() {
        let t = Terminology::for_paradigm(DatabaseParadigm::Relational);

        assert_eq!(t.container(), "Table");
        assert_eq!(t.containers(), "Tables");
        assert_eq!(t.item(), "Row");
        assert_eq!(t.items(), "Rows");
        assert_eq!(t.attribute(), "Column");
        assert_eq!(t.attributes(), "Columns");
        assert_eq!(t.reference(), "Foreign Key");
        assert_eq!(t.references(), "Foreign Keys");
        assert_eq!(t.item_count(), "Row Count");
        assert_eq!(t.query_verb(), "Query");
        assert!(t.is_relational());
        assert!(!t.is_document());
    }

    #[test]
    fn test_document_terminology() {
        let t = Terminology::for_paradigm(DatabaseParadigm::Document);

        assert_eq!(t.container(), "Collection");
        assert_eq!(t.containers(), "Collections");
        assert_eq!(t.item(), "Document");
        assert_eq!(t.items(), "Documents");
        assert_eq!(t.attribute(), "Field");
        assert_eq!(t.attributes(), "Fields");
        assert_eq!(t.reference(), "Reference");
        assert_eq!(t.references(), "References");
        assert_eq!(t.item_count(), "Document Count");
        assert_eq!(t.query_verb(), "Find");
        assert!(!t.is_relational());
        assert!(t.is_document());
    }

    #[test]
    fn test_keyvalue_terminology() {
        let t = Terminology::for_paradigm(DatabaseParadigm::KeyValue);

        assert_eq!(t.container(), "Bucket");
        assert_eq!(t.item(), "Entry");
        assert_eq!(t.attribute(), "Key");
        assert_eq!(t.reference(), "Link");
        assert_eq!(t.query_verb(), "Get");
    }

    #[test]
    fn test_graph_terminology() {
        let t = Terminology::for_paradigm(DatabaseParadigm::Graph);

        assert_eq!(t.container(), "Graph");
        assert_eq!(t.item(), "Node");
        assert_eq!(t.attribute(), "Property");
        assert_eq!(t.reference(), "Edge");
        assert_eq!(t.query_verb(), "Match");
    }

    #[test]
    fn test_section_headers() {
        let relational = Terminology::for_paradigm(DatabaseParadigm::Relational);
        assert_eq!(relational.attribute_section_header(), "### Columns:");
        assert_eq!(relational.reference_section_header(), "### Foreign Keys:");

        let document = Terminology::for_paradigm(DatabaseParadigm::Document);
        assert_eq!(document.attribute_section_header(), "### Fields:");
        assert_eq!(document.reference_section_header(), "### References:");
    }

    #[test]
    fn test_default_is_relational() {
        let t = Terminology::default();
        assert!(t.is_relational());
        assert_eq!(t.container(), "Table");
    }
}
