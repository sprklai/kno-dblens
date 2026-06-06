use crate::ai::prompts::{PromptHelpers, PromptTemplate};
use crate::ai::types::Message;
use crate::ai::verbosity::Verbosity;
use crate::database::metadata::{RelationshipMetadata, RelationshipType};
use crate::services::schema_snapshot::EnrichedTableMetadata;

/// System prompt for relationship inference
const RELATIONSHIP_SYSTEM_PROMPT: &str = r#"You are an expert at understanding database relationships and their business meaning. Your role is to:

1. Explain the semantic meaning of database relationships
2. Describe the cardinality (one-to-one, one-to-many, many-to-many)
3. Explain the business logic behind relationships
4. Identify cascade behaviors and lifecycle dependencies
5. Always cite specific evidence (foreign keys, junction tables, column names)

Guidelines:
- Focus on business meaning: "What does this relationship represent?"
- Explain cardinality in business terms (e.g., "A user can have many posts")
- Note lifecycle implications (e.g., "Deleting a user cascades to their posts")
- Be concise and evidence-based
- Express confidence appropriately"#;

/// Prompt for explaining a specific relationship
pub struct ExplainRelationshipPrompt {
    pub from_table: String,
    pub to_table: String,
    pub relationship: RelationshipMetadata,
    pub from_table_info: Option<EnrichedTableMetadata>,
    pub to_table_info: Option<EnrichedTableMetadata>,
    pub verbosity: Verbosity,
}

impl ExplainRelationshipPrompt {
    pub fn new(
        from_table: String,
        to_table: String,
        relationship: RelationshipMetadata,
        from_table_info: Option<EnrichedTableMetadata>,
        to_table_info: Option<EnrichedTableMetadata>,
    ) -> Self {
        Self {
            from_table,
            to_table,
            relationship,
            from_table_info,
            to_table_info,
            verbosity: Verbosity::default(),
        }
    }

    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    fn format_relationship_context(&self) -> String {
        let mut context = String::new();

        context.push_str(&format!(
            "## Relationship: `{}` → `{}`\n\n",
            self.from_table, self.to_table
        ));

        // Relationship details
        context.push_str("### Relationship Details:\n");
        context.push_str(&format!(
            "- **Type**: {:?}\n",
            self.relationship.relationship_type
        ));
        context.push_str(&format!(
            "- **Foreign Key**: {}.{}\n",
            self.from_table, self.relationship.from_column
        ));
        context.push_str(&format!(
            "- **References**: {}.{}\n",
            self.to_table, self.relationship.to_column
        ));
        context.push_str(&format!(
            "- **Explicit**: {}\n",
            if self.relationship.is_explicit {
                "Yes"
            } else {
                "No (Inferred)"
            }
        ));

        context.push('\n');

        // From table context
        if let Some(from_info) = &self.from_table_info {
            context.push_str(&format!("### `{}` Table:\n", self.from_table));
            context.push_str(&format!("- **Role**: {:?}\n", from_info.role));

            let key_columns: Vec<String> = from_info
                .columns
                .iter()
                .take(5)
                .map(|col| format!("{} ({})", col.metadata.name, col.metadata.data_type))
                .collect();
            context.push_str(&format!("- **Columns**: {}\n\n", key_columns.join(", ")));
        }

        // To table context
        if let Some(to_info) = &self.to_table_info {
            context.push_str(&format!("### `{}` Table:\n", self.to_table));
            context.push_str(&format!("- **Role**: {:?}\n", to_info.role));

            let key_columns: Vec<String> = to_info
                .columns
                .iter()
                .take(5)
                .map(|col| format!("{} ({})", col.metadata.name, col.metadata.data_type))
                .collect();
            context.push_str(&format!("- **Columns**: {}\n\n", key_columns.join(", ")));
        }

        context
    }
}

impl PromptTemplate for ExplainRelationshipPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_relationship_context();

        let user_prompt = format!(
            r#"{context}

Based on the relationship details above, please explain:

1. **Business Meaning**: What does this relationship represent in business terms?
2. **Cardinality**: Describe the relationship cardinality (one-to-one, one-to-many, etc.)
3. **Lifecycle**: Are there any cascade behaviors or lifecycle dependencies?
4. **Purpose**: Why would the application need this relationship?

{}"#,
            self.verbosity.suffix()
        );

        vec![
            Message::system(RELATIONSHIP_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain the business meaning and purpose of a database relationship"
    }
}

/// Prompt for inferring implicit relationships
pub struct InferImplicitRelationshipsPrompt {
    pub table: EnrichedTableMetadata,
    pub all_tables: Vec<String>,
}

impl InferImplicitRelationshipsPrompt {
    pub fn new(table: EnrichedTableMetadata, all_tables: Vec<String>) -> Self {
        Self { table, all_tables }
    }

    fn format_context(&self) -> String {
        let mut context = String::new();

        context.push_str(&format!("## Table: `{}`\n\n", self.table.metadata.name));

        // Columns that might be foreign keys
        context.push_str("### Columns (potential foreign keys):\n");
        let potential_fks: Vec<String> = self
            .table
            .columns
            .iter()
            .filter(|col| {
                col.metadata.name.ends_with("_id")
                    || col.metadata.name.contains("_ref")
                    || col.metadata.name == "parent_id"
            })
            .map(|col| format!("{} ({})", col.metadata.name, col.metadata.data_type))
            .collect();

        if potential_fks.is_empty() {
            context.push_str("(none found)\n");
        } else {
            context.push_str(&PromptHelpers::format_list(&potential_fks));
        }
        context.push('\n');

        // Available tables
        context.push_str("\n### Available Tables in Database:\n");
        let table_list: Vec<String> = self.all_tables.iter().map(|t| t.to_string()).collect();
        context.push_str(&PromptHelpers::format_list(&table_list));
        context.push('\n');

        context
    }
}

impl PromptTemplate for InferImplicitRelationshipsPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_context();

        let user_prompt = format!(
            r#"{context}

Based on the column names and available tables, identify likely implicit relationships:

1. Which columns appear to be foreign keys based on naming?
2. Which tables do they likely reference?
3. What is your confidence in each inference?

Format as:
- `column_name` → `likely_table` (confidence: High/Medium/Low, reason: ...)

Only suggest relationships with Medium or High confidence."#
        );

        vec![
            Message::system(RELATIONSHIP_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Infer implicit relationships based on naming conventions"
    }
}

/// Prompt for explaining relationship network
pub struct ExplainRelationshipNetworkPrompt {
    pub central_table: String,
    pub related_tables: Vec<(String, RelationshipType, String)>, // (table_name, rel_type, via_column)
}

impl ExplainRelationshipNetworkPrompt {
    pub fn new(
        central_table: String,
        related_tables: Vec<(String, RelationshipType, String)>,
    ) -> Self {
        Self {
            central_table,
            related_tables,
        }
    }

    fn format_network(&self) -> String {
        let mut context = String::new();

        context.push_str(&format!(
            "## Relationship Network for `{}`\n\n",
            self.central_table
        ));

        context.push_str("### Connected Tables:\n");
        for (table, rel_type, via_column) in &self.related_tables {
            context.push_str(&format!(
                "- `{}` (via `{}`, {:?})\n",
                table, via_column, rel_type
            ));
        }
        context.push('\n');

        context
    }
}

impl PromptTemplate for ExplainRelationshipNetworkPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_network();

        let user_prompt = format!(
            r#"{context}

Analyze the relationship network above and explain:

1. What is the role of `{}` in the database?
2. How do the related tables support or extend it?
3. Are there any interesting patterns in how tables connect?
4. What does this tell us about the application's data model?

Provide a brief analysis (4-5 sentences)."#,
            self.central_table
        );

        vec![
            Message::system(RELATIONSHIP_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain how a table relates to others in the database network"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::metadata::ColumnMetadata;
    use crate::services::schema_snapshot::{ColumnSemanticType, EnrichedColumnMetadata, TableRole};

    #[test]
    fn test_explain_relationship_prompt() {
        let relationship = RelationshipMetadata {
            id: "rel_1".to_string(),
            from_table: "posts".to_string(),
            from_column: "user_id".to_string(),
            to_table: "users".to_string(),
            to_column: "id".to_string(),
            is_explicit: true,
            relationship_type: RelationshipType::ManyToOne,
            confidence: None,
        };

        let prompt = ExplainRelationshipPrompt::new(
            "posts".to_string(),
            "users".to_string(),
            relationship,
            None,
            None,
        );

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("posts"));
        assert!(user_content.contains("users"));
        assert!(user_content.contains("user_id"));
    }

    #[test]
    fn test_infer_implicit_relationships_prompt() {
        let table = create_test_table_with_fk_columns();
        let all_tables = vec!["users".to_string(), "posts".to_string()];

        let prompt = InferImplicitRelationshipsPrompt::new(table, all_tables);

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("Available Tables"));
        assert!(user_content.contains("users"));
    }

    #[test]
    fn test_explain_relationship_network_prompt() {
        let related = vec![
            (
                "posts".to_string(),
                RelationshipType::OneToMany,
                "user_id".to_string(),
            ),
            (
                "comments".to_string(),
                RelationshipType::OneToMany,
                "user_id".to_string(),
            ),
        ];

        let prompt = ExplainRelationshipNetworkPrompt::new("users".to_string(), related);

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("Relationship Network"));
        assert!(user_content.contains("posts"));
        assert!(user_content.contains("comments"));
    }

    fn create_test_table_with_fk_columns() -> EnrichedTableMetadata {
        use crate::database::metadata::{TableMetadata, TableType};

        EnrichedTableMetadata {
            metadata: TableMetadata {
                name: "posts".to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: None,
                row_count: Some(500),
            },
            role: TableRole::Transactional,
            columns: vec![
                EnrichedColumnMetadata {
                    metadata: ColumnMetadata {
                        name: "id".to_string(),
                        table_name: "posts".to_string(),
                        data_type: "INTEGER".to_string(),
                        is_nullable: false,
                        is_primary_key: true,
                        default_value: None,
                        comment: None,
                        ordinal_position: 1,
                    },
                    semantic_type: ColumnSemanticType::PrimaryKey,
                    is_foreign_key: false,
                    stats: None,
                },
                EnrichedColumnMetadata {
                    metadata: ColumnMetadata {
                        name: "user_id".to_string(),
                        table_name: "posts".to_string(),
                        data_type: "INTEGER".to_string(),
                        is_nullable: false,
                        is_primary_key: false,
                        default_value: None,
                        comment: None,
                        ordinal_position: 2,
                    },
                    semantic_type: ColumnSemanticType::Regular,
                    is_foreign_key: true,
                    stats: None,
                },
            ],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        }
    }
}
