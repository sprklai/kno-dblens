//! AI prompts for document database collections.
//!
//! This module provides prompts for explaining MongoDB collections, fields,
//! and document relationships. The prompts are designed to be database-agnostic
//! and can work with any document database that uses the same metadata structures.

use crate::ai::prompts::{PromptHelpers, PromptTemplate};
use crate::ai::types::Message;
use crate::ai::verbosity::Verbosity;
use crate::database::metadata::{
    BsonType, CollectionMetadata, DocumentRelationshipMetadata, DocumentRelationshipType,
    FieldMetadata, SchemaInference,
};

/// System prompt for document database analysis tasks.
const COLLECTION_SYSTEM_PROMPT: &str = r#"You are an expert document database analyst. Your role is to:

1. Analyze document collection structures (collections, fields, embedded documents, references)
2. Infer semantic meaning from document patterns and field names
3. Explain what data represents in business terms
4. Always cite specific evidence from the schema
5. Be concise and factual - avoid speculation
6. Express uncertainty when appropriate

Guidelines:
- Focus on WHAT the collection represents, not HOW it should be designed
- Cite evidence: reference specific field names, types, patterns
- Use confidence qualifiers (likely, probably, appears to) when inferring
- Mention patterns you observe (naming conventions, data types, relationships)
- Understand that document databases are schema-flexible - fields may be optional
- Consider embedded documents and references as relationship indicators
- Keep explanations under 3-4 sentences unless asked for detail"#;

// ============================================================================
// Collection Explanation Prompt
// ============================================================================

/// Prompt for explaining a collection's purpose and structure.
///
/// This prompt analyzes collection metadata, inferred schema, field patterns,
/// and detected relationships to provide a comprehensive explanation.
pub struct CollectionExplanationPrompt {
    /// Collection metadata
    pub collection: CollectionMetadata,
    /// Field metadata from schema inference
    pub fields: Vec<FieldMetadata>,
    /// Schema inference results
    pub schema_inference: SchemaInference,
    /// Detected relationships
    pub relationships: Vec<DocumentRelationshipMetadata>,
    /// Verbosity level for the explanation
    pub verbosity: Verbosity,
}

impl CollectionExplanationPrompt {
    /// Create a new collection explanation prompt.
    pub fn new(
        collection: CollectionMetadata,
        fields: Vec<FieldMetadata>,
        schema_inference: SchemaInference,
        relationships: Vec<DocumentRelationshipMetadata>,
    ) -> Self {
        Self {
            collection,
            fields,
            schema_inference,
            relationships,
            verbosity: Verbosity::default(),
        }
    }

    /// Set the verbosity level.
    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    /// Format the collection context for the prompt.
    fn format_collection_context(&self) -> String {
        let mut context = String::new();

        // Collection header
        context.push_str(&format!(
            "## Collection: `{}`\n\n",
            self.collection.name
        ));

        // Basic info
        context.push_str("### Basic Information:\n");
        context.push_str(&format!("- **Database**: {}\n", self.collection.database));
        context.push_str(&format!(
            "- **Type**: {:?}\n",
            self.collection.collection_type
        ));

        if let Some(count) = self.collection.estimated_document_count {
            context.push_str(&format!("- **Estimated Documents**: {}\n", count));
        }

        if self.collection.is_capped {
            context.push_str("- **Capped Collection**: Yes\n");
            if let Some(max_size) = self.collection.capped_max_size {
                context.push_str(&format!("  - Max Size: {} bytes\n", max_size));
            }
            if let Some(max_docs) = self.collection.capped_max_documents {
                context.push_str(&format!("  - Max Documents: {}\n", max_docs));
            }
        }

        context.push('\n');

        // Schema inference summary
        context.push_str("### Schema Analysis:\n");
        context.push_str(&format!(
            "- **Documents Sampled**: {}\n",
            self.schema_inference.documents_sampled
        ));
        context.push_str(&format!(
            "- **Schema Confidence**: {:.1}%\n",
            self.schema_inference.confidence_score * 100.0
        ));
        context.push_str(&format!(
            "- **Consistent Schema**: {}\n",
            if self.schema_inference.is_consistent {
                "Yes"
            } else {
                "No (polymorphic collection)"
            }
        ));

        // Document types (if polymorphic)
        if !self.schema_inference.document_types.is_empty() {
            context.push_str(&format!(
                "- **Document Types Detected**: {}\n",
                self.schema_inference.document_types.len()
            ));
            for doc_type in &self.schema_inference.document_types {
                context.push_str(&format!("  - {}\n", doc_type.name));
            }
        }

        context.push('\n');

        // Fields table
        if !self.fields.is_empty() {
            context.push_str(&format!("### Fields ({}):\n\n", self.fields.len()));

            let headers = &["Name", "Types", "Presence", "Indexed", "Notes"];
            let rows: Vec<Vec<String>> = self
                .fields
                .iter()
                .take(20) // Limit to avoid overwhelming the prompt
                .map(|field| {
                    let types_str = field
                        .data_types
                        .iter()
                        .map(|t| format!("{:?}", t))
                        .collect::<Vec<_>>()
                        .join(", ");

                    let notes = self.build_field_notes(field);

                    vec![
                        PromptHelpers::escape_markdown(&field.name),
                        types_str,
                        format!("{:.0}%", field.presence_percentage),
                        if field.is_indexed { "Yes" } else { "No" }.to_string(),
                        notes,
                    ]
                })
                .collect();

            context.push_str(&PromptHelpers::format_table(headers, &rows));

            if self.fields.len() > 20 {
                context.push_str(&format!(
                    "\n*...and {} more fields*\n",
                    self.fields.len() - 20
                ));
            }

            context.push('\n');
        }

        // Relationships
        if !self.relationships.is_empty() {
            context.push_str("\n### Relationships:\n");
            for rel in &self.relationships {
                let rel_desc = match rel.relationship_type {
                    DocumentRelationshipType::ManualReference => {
                        format!(
                            "- `{}` → `{}` (Manual Reference via `{}`)",
                            rel.from_collection, rel.to_collection, rel.field_path
                        )
                    }
                    DocumentRelationshipType::DbRef => {
                        format!(
                            "- `{}` → `{}` (DBRef via `{}`)",
                            rel.from_collection, rel.to_collection, rel.field_path
                        )
                    }
                    DocumentRelationshipType::Embedded => {
                        format!(
                            "- `{}` embeds documents at `{}`",
                            rel.from_collection, rel.field_path
                        )
                    }
                    DocumentRelationshipType::ArrayReference => {
                        format!(
                            "- `{}` → `{}` (Array of References via `{}`)",
                            rel.from_collection, rel.to_collection, rel.field_path
                        )
                    }
                };
                context.push_str(&format!("{}\n", rel_desc));
            }
            context.push('\n');
        }

        context
    }

    /// Build notes for a field based on its characteristics.
    fn build_field_notes(&self, field: &FieldMetadata) -> String {
        let mut notes = Vec::new();

        if field.name == "_id" {
            notes.push("Primary Key".to_string());
        }

        if field.is_reference {
            if let Some(ref target) = field.reference_target {
                notes.push(format!("Ref → {}", target));
            } else {
                notes.push("Reference".to_string());
            }
        }

        if field.is_embedded_document {
            notes.push("Embedded Doc".to_string());
        }

        if field.is_array {
            if let Some(ref stats) = field.array_stats {
                notes.push(format!("Array (avg: {:.1})", stats.avg_length));
            } else {
                notes.push("Array".to_string());
            }
        }

        if field.presence_percentage < 50.0 {
            notes.push("Sparse".to_string());
        }

        notes.join(", ")
    }
}

impl PromptTemplate for CollectionExplanationPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_collection_context();

        let user_prompt = format!(
            r#"{context}

Based on the collection structure above, please:

1. Explain what this collection likely represents (in 1-2 sentences)
2. Describe the collection's primary purpose in the application
3. Identify key fields and their significance
4. Note any patterns (naming conventions, data modeling choices)
5. Explain any detected relationships

Format your response as:

**Purpose**: [Brief explanation of what this collection stores]

**Key Observations**:
- [Observation 1 with evidence]
- [Observation 2 with evidence]
- [Observation 3 with evidence]

**Data Model Insights**:
- [Insight about schema design]
- [Insight about relationships]

**Confidence**: [High/Medium/Low] - [Brief justification]

{}"#,
            self.verbosity.suffix()
        );

        vec![
            Message::system(COLLECTION_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain a document collection's purpose, structure, and relationships"
    }
}

// ============================================================================
// Field Explanation Prompt
// ============================================================================

/// Prompt for explaining a document field's purpose.
///
/// This prompt analyzes a specific field's metadata, types, patterns,
/// and sample values to provide a detailed explanation.
pub struct FieldExplanationPrompt {
    /// Collection name this field belongs to
    pub collection_name: String,
    /// The field to explain
    pub field: FieldMetadata,
    /// Other fields in the same collection (for context)
    pub related_fields: Vec<FieldMetadata>,
    /// Verbosity level for the explanation
    pub verbosity: Verbosity,
}

impl FieldExplanationPrompt {
    /// Create a new field explanation prompt.
    pub fn new(
        collection_name: String,
        field: FieldMetadata,
        related_fields: Vec<FieldMetadata>,
    ) -> Self {
        Self {
            collection_name,
            field,
            related_fields,
            verbosity: Verbosity::default(),
        }
    }

    /// Set the verbosity level.
    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    /// Format the field context for the prompt.
    fn format_field_context(&self) -> String {
        let mut context = String::new();

        // Field header
        context.push_str(&format!(
            "## Field: `{}.{}`\n\n",
            self.collection_name, self.field.name
        ));

        // Field details
        context.push_str("### Field Details:\n");

        // Types
        let types_str = self
            .field
            .data_types
            .iter()
            .map(|t| format!("{:?}", t))
            .collect::<Vec<_>>()
            .join(", ");
        context.push_str(&format!("- **Types Observed**: {}\n", types_str));

        // Presence
        context.push_str(&format!(
            "- **Presence**: {:.1}% of documents\n",
            self.field.presence_percentage
        ));

        // Indexing
        if self.field.is_indexed {
            context.push_str(&format!(
                "- **Indexed**: Yes ({})\n",
                self.field.index_types.join(", ")
            ));
        } else {
            context.push_str("- **Indexed**: No\n");
        }

        // Special characteristics
        if self.field.name == "_id" {
            context.push_str("- **Primary Key**: Yes (MongoDB document ID)\n");
        }

        if self.field.is_reference {
            context.push_str("- **Reference Field**: Yes\n");
            if let Some(ref target) = self.field.reference_target {
                context.push_str(&format!("  - Target Collection: `{}`\n", target));
            }
        }

        if self.field.is_embedded_document {
            context.push_str("- **Embedded Document**: Yes\n");
            if let Some(ref nested) = self.field.nested_fields {
                context.push_str(&format!(
                    "  - Nested Fields: {}\n",
                    nested.join(", ")
                ));
            }
        }

        if self.field.is_array {
            context.push_str("- **Array Field**: Yes\n");
            if let Some(ref stats) = self.field.array_stats {
                context.push_str(&format!("  - Average Length: {:.1}\n", stats.avg_length));
                context.push_str(&format!("  - Max Length: {}\n", stats.max_length));
                if stats.min_length == 0 {
                    context.push_str("  - Can be Empty: Yes\n");
                }
            }
        }

        // Sample values
        if !self.field.sample_values.is_empty() {
            context.push_str("\n### Sample Values:\n");
            for (i, value) in self.field.sample_values.iter().take(5).enumerate() {
                let value_str = PromptHelpers::truncate(&value.to_string(), 100);
                context.push_str(&format!(
                    "{}. `{}`\n",
                    i + 1,
                    PromptHelpers::escape_markdown(&value_str)
                ));
            }
        }

        // Related fields context
        if !self.related_fields.is_empty() {
            context.push_str("\n### Related Fields in Collection:\n");
            let related_list: Vec<String> = self
                .related_fields
                .iter()
                .take(5)
                .map(|f| {
                    let types = f
                        .data_types
                        .iter()
                        .map(|t| format!("{:?}", t))
                        .collect::<Vec<_>>()
                        .join("/");
                    format!("{} ({})", f.name, types)
                })
                .collect();
            context.push_str(&PromptHelpers::format_list(&related_list));
            context.push('\n');
        }

        context
    }
}

impl PromptTemplate for FieldExplanationPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_field_context();

        let user_prompt = format!(
            r#"{context}

Based on the field details above, please:

1. Explain what this field likely stores
2. Describe its business purpose
3. Note any patterns or conventions in the naming/type
4. If it's a reference or embedded document, explain the relationship
5. Cite specific evidence

Format your response as:

**Purpose**: [Brief explanation of what this field stores]

**Key Details**:
- [Detail 1 with evidence]
- [Detail 2 with evidence]
- [Detail 3 with evidence]

**Confidence**: [High/Medium/Low] - [Brief justification]

{}"#,
            self.verbosity.suffix()
        );

        vec![
            Message::system(COLLECTION_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain what a document field represents and its purpose"
    }
}

// ============================================================================
// Document Relationship Prompt
// ============================================================================

/// Prompt for explaining document relationships.
///
/// This prompt analyzes relationships between collections and provides
/// explanations of how documents are connected.
pub struct DocumentRelationshipPrompt {
    /// The relationship to explain
    pub relationship: DocumentRelationshipMetadata,
    /// Source collection fields (for context)
    pub source_fields: Vec<FieldMetadata>,
    /// Verbosity level for the explanation
    pub verbosity: Verbosity,
}

impl DocumentRelationshipPrompt {
    /// Create a new document relationship prompt.
    pub fn new(
        relationship: DocumentRelationshipMetadata,
        source_fields: Vec<FieldMetadata>,
    ) -> Self {
        Self {
            relationship,
            source_fields,
            verbosity: Verbosity::default(),
        }
    }

    /// Set the verbosity level.
    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    /// Format the relationship context for the prompt.
    fn format_relationship_context(&self) -> String {
        let mut context = String::new();

        // Relationship header
        let rel_type_str = match self.relationship.relationship_type {
            DocumentRelationshipType::ManualReference => "Manual Reference",
            DocumentRelationshipType::DbRef => "DBRef",
            DocumentRelationshipType::Embedded => "Embedded Document",
            DocumentRelationshipType::ArrayReference => "Array of References",
        };

        context.push_str(&format!("## Relationship: {}\n\n", rel_type_str));

        // Relationship details
        context.push_str("### Connection:\n");
        context.push_str(&format!(
            "- **From Collection**: `{}`\n",
            self.relationship.from_collection
        ));
        context.push_str(&format!(
            "- **To Collection**: `{}`\n",
            self.relationship.to_collection
        ));
        context.push_str(&format!(
            "- **Through Field**: `{}`\n",
            self.relationship.field_path
        ));
        context.push_str(&format!(
            "- **Cardinality**: {:?}\n",
            self.relationship.cardinality
        ));
        context.push_str(&format!(
            "- **Confidence**: {:.1}%\n",
            self.relationship.confidence * 100.0
        ));

        // Embedded relationship details
        if let Some(ref embedded) = self.relationship.embedded {
            context.push_str(&format!(
                "- **Embedded Structure**: {:?}\n",
                embedded.structure
            ));
            if let Some(avg) = embedded.avg_embedded_count {
                context.push_str(&format!("- **Average Embedded Count**: {:.1}\n", avg));
            }
        }

        // Source field context
        if let Some(source_field) = self
            .source_fields
            .iter()
            .find(|f| f.name == self.relationship.field_path)
        {
            context.push_str("\n### Source Field Details:\n");

            let types_str = source_field
                .data_types
                .iter()
                .map(|t| format!("{:?}", t))
                .collect::<Vec<_>>()
                .join(", ");
            context.push_str(&format!("- **Types**: {}\n", types_str));
            context.push_str(&format!(
                "- **Presence**: {:.1}%\n",
                source_field.presence_percentage
            ));

            if !source_field.sample_values.is_empty() {
                context.push_str("- **Sample Values**:\n");
                for value in source_field.sample_values.iter().take(3) {
                    let value_str = PromptHelpers::truncate(&value.to_string(), 60);
                    context.push_str(&format!("  - `{}`\n", value_str));
                }
            }
        }

        context.push('\n');
        context
    }
}

impl PromptTemplate for DocumentRelationshipPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_relationship_context();

        let user_prompt = format!(
            r#"{context}

Based on the relationship details above, please:

1. Explain the business meaning of this relationship
2. Describe how the documents are connected
3. Explain why this relationship type might have been chosen
4. Note any data modeling implications

Format your response as:

**Relationship Meaning**: [What this relationship represents]

**How It Works**:
- [Explanation of the connection mechanism]
- [Data flow or access patterns]

**Data Model Implications**:
- [Implications for querying]
- [Implications for data consistency]

**Confidence**: [High/Medium/Low] - [Brief justification]

{}"#,
            self.verbosity.suffix()
        );

        vec![
            Message::system(COLLECTION_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain a document relationship and its data model implications"
    }
}

// ============================================================================
// Schema Overview Prompt
// ============================================================================

/// Prompt for providing an overview of multiple collections.
///
/// This prompt analyzes multiple collections to identify patterns,
/// relationships, and overall database design.
pub struct CollectionOverviewPrompt {
    /// Collections to analyze
    pub collections: Vec<(CollectionMetadata, Vec<FieldMetadata>)>,
    /// All detected relationships
    pub relationships: Vec<DocumentRelationshipMetadata>,
}

impl CollectionOverviewPrompt {
    /// Create a new collection overview prompt.
    pub fn new(
        collections: Vec<(CollectionMetadata, Vec<FieldMetadata>)>,
        relationships: Vec<DocumentRelationshipMetadata>,
    ) -> Self {
        Self {
            collections,
            relationships,
        }
    }

    /// Format the overview context for the prompt.
    fn format_overview_context(&self) -> String {
        let mut context = String::new();

        context.push_str("## Document Database Overview\n\n");

        // Collections summary
        context.push_str("### Collections:\n\n");
        for (collection, fields) in &self.collections {
            context.push_str(&format!("#### `{}`\n", collection.name));
            context.push_str(&format!("- **Type**: {:?}\n", collection.collection_type));

            if let Some(count) = collection.estimated_document_count {
                context.push_str(&format!("- **Documents**: ~{}\n", count));
            }

            context.push_str(&format!("- **Fields**: {}\n", fields.len()));

            // Key fields
            let key_fields: Vec<String> = fields
                .iter()
                .filter(|f| {
                    f.name == "_id"
                        || f.is_reference
                        || f.is_indexed
                        || f.is_embedded_document
                })
                .take(5)
                .map(|f| {
                    let types = f
                        .data_types
                        .iter()
                        .map(|t| format!("{:?}", t))
                        .collect::<Vec<_>>()
                        .join("/");
                    format!("{} ({})", f.name, types)
                })
                .collect();

            if !key_fields.is_empty() {
                context.push_str(&format!("- **Key Fields**: {}\n", key_fields.join(", ")));
            }

            context.push('\n');
        }

        // Relationships
        if !self.relationships.is_empty() {
            context.push_str("### Relationships:\n");
            for rel in &self.relationships {
                let rel_type = match rel.relationship_type {
                    DocumentRelationshipType::ManualReference => "ref",
                    DocumentRelationshipType::DbRef => "dbref",
                    DocumentRelationshipType::Embedded => "embeds",
                    DocumentRelationshipType::ArrayReference => "array-ref",
                };
                context.push_str(&format!(
                    "- `{}` --[{}]--> `{}`\n",
                    rel.from_collection, rel_type, rel.to_collection
                ));
            }
            context.push('\n');
        }

        context
    }
}

impl PromptTemplate for CollectionOverviewPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_overview_context();

        let user_prompt = format!(
            r#"{context}

Analyze the database schema above and identify:

1. **Database Purpose**: What application domain does this database serve?
2. **Naming Conventions**: What patterns do you see in collection/field names?
3. **Data Model Style**: Is it more normalized or denormalized? Why?
4. **Key Collections**: Which collections are central to the application?
5. **Relationship Patterns**: How are documents connected?

Provide clear, evidence-based observations."#
        );

        vec![
            Message::system(COLLECTION_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Provide an overview of the document database structure and patterns"
    }
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::metadata::{Cardinality, CollectionType};

    fn create_test_collection() -> CollectionMetadata {
        CollectionMetadata {
            name: "users".to_string(),
            database: "testdb".to_string(),
            collection_type: CollectionType::Collection,
            estimated_document_count: Some(1000),
            size_bytes: Some(1024000),
            avg_document_size: Some(1024),
            is_capped: false,
            capped_max_size: None,
            capped_max_documents: None,
            validation_rules: None,
            comment: None,
        }
    }

    fn create_test_field(name: &str, types: Vec<BsonType>) -> FieldMetadata {
        FieldMetadata {
            name: name.to_string(),
            collection_name: "users".to_string(),
            data_types: types,
            presence_percentage: 100.0,
            is_indexed: name == "_id",
            index_types: if name == "_id" {
                vec!["unique".to_string()]
            } else {
                vec![]
            },
            is_array: false,
            array_stats: None,
            is_embedded_document: false,
            nested_fields: None,
            sample_values: vec![],
            is_reference: false,
            reference_target: None,
        }
    }

    fn create_test_schema_inference() -> SchemaInference {
        SchemaInference {
            documents_sampled: 100,
            confidence_score: 0.95,
            is_consistent: true,
            document_types: vec![],
        }
    }

    #[test]
    fn test_collection_explanation_prompt() {
        let collection = create_test_collection();
        let fields = vec![
            create_test_field("_id", vec![BsonType::ObjectId]),
            create_test_field("email", vec![BsonType::String]),
            create_test_field("createdAt", vec![BsonType::Date]),
        ];
        let schema = create_test_schema_inference();

        let prompt = CollectionExplanationPrompt::new(collection, fields, schema, vec![]);
        let messages = prompt.render();

        assert_eq!(messages.len(), 2);
        assert_eq!(messages[0].role, crate::ai::types::MessageRole::System);
        assert_eq!(messages[1].role, crate::ai::types::MessageRole::User);

        // Check that context includes collection name
        let user_content = &messages[1].content;
        assert!(user_content.contains("users"));
        assert!(user_content.contains("Fields"));
        assert!(user_content.contains("email"));
    }

    #[test]
    fn test_field_explanation_prompt() {
        let field = create_test_field("email", vec![BsonType::String]);
        let related = vec![
            create_test_field("_id", vec![BsonType::ObjectId]),
            create_test_field("name", vec![BsonType::String]),
        ];

        let prompt = FieldExplanationPrompt::new("users".to_string(), field, related);
        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("users.email"));
        assert!(user_content.contains("String"));
    }

    #[test]
    fn test_document_relationship_prompt() {
        let relationship = DocumentRelationshipMetadata {
            from_collection: "orders".to_string(),
            to_collection: "users".to_string(),
            relationship_type: DocumentRelationshipType::ManualReference,
            field_path: "userId".to_string(),
            confidence: 0.9,
            cardinality: Cardinality::ManyToOne,
            embedded: None,
        };

        let source_fields = vec![create_test_field(
            "userId",
            vec![BsonType::ObjectId],
        )];

        let prompt = DocumentRelationshipPrompt::new(relationship, source_fields);
        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("orders"));
        assert!(user_content.contains("users"));
        assert!(user_content.contains("userId"));
        assert!(user_content.contains("Manual Reference"));
    }

    #[test]
    fn test_collection_overview_prompt() {
        let collections = vec![(
            create_test_collection(),
            vec![
                create_test_field("_id", vec![BsonType::ObjectId]),
                create_test_field("email", vec![BsonType::String]),
            ],
        )];

        let prompt = CollectionOverviewPrompt::new(collections, vec![]);
        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("users"));
        assert!(user_content.contains("Database Purpose"));
    }

    #[test]
    fn test_verbosity_applied() {
        let collection = create_test_collection();
        let schema = create_test_schema_inference();

        let prompt = CollectionExplanationPrompt::new(collection, vec![], schema, vec![])
            .with_verbosity(Verbosity::Detailed);

        let messages = prompt.render();
        let user_content = &messages[1].content;

        assert!(user_content.contains("6-8 sentences"));
    }
}
