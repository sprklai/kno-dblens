//! MongoDB-specific functionality.
//!
//! This module provides MongoDB-specific implementations for:
//!
//! - **Schema inference**: Analyzing documents to detect field types and structure
//! - **Relationship detection**: Finding references between collections
//! - **Field analysis**: Analyzing field patterns and statistics
//!
//! # Architecture
//!
//! MongoDB is a document database without enforced schemas. Unlike relational
//! databases where schema is defined upfront, MongoDB requires runtime analysis
//! to understand document structure. This module provides tools to:
//!
//! 1. Sample documents and infer common field types
//! 2. Detect embedded documents vs arrays
//! 3. Find manual references (ObjectId fields pointing to other collections)
//! 4. Identify patterns like DBRef and embedded relationships

pub mod field_analyzer;
pub mod relationship_detector;
pub mod schema_inference;

// Re-export commonly used types
pub use field_analyzer::FieldAnalyzer;
pub use relationship_detector::RelationshipDetector;
pub use schema_inference::SchemaInferencer;
