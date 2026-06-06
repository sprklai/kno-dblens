use crate::ai::prompts::{PromptHelpers, PromptTemplate};
use crate::ai::types::Message;
use crate::ai::verbosity::Verbosity;
use crate::services::schema_snapshot::{
    ColumnSemanticType, EnrichedColumnMetadata, EnrichedTableMetadata,
};

/// System prompt for schema interpretation tasks
const SCHEMA_SYSTEM_PROMPT: &str = r#"You are an expert database schema analyst. Your role is to:

1. Analyze database schema structures (tables, columns, constraints, relationships)
2. Infer semantic meaning from structural patterns
3. Explain what data represents in business terms
4. Always cite specific evidence from the schema
5. Be concise and factual - avoid speculation
6. Express uncertainty when appropriate

Guidelines:
- Focus on WHAT the schema represents, not HOW it should be designed
- Cite evidence: reference specific column names, types, constraints
- Use confidence qualifiers (likely, probably, appears to) when inferring
- Mention patterns you observe (naming conventions, data types, relationships)
- Keep explanations under 3-4 sentences unless asked for detail"#;

/// Prompt for explaining a table's purpose
pub struct ExplainTablePrompt {
    pub table: EnrichedTableMetadata,
    pub verbosity: Verbosity,
}

impl ExplainTablePrompt {
    pub fn new(table: EnrichedTableMetadata) -> Self {
        Self {
            table,
            verbosity: Verbosity::default(),
        }
    }

    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    fn format_table_context(&self) -> String {
        let mut context = String::new();

        // Table name and role
        context.push_str(&format!("## Table: `{}`\n\n", self.table.metadata.name));

        if let Some(comment) = &self.table.metadata.comment {
            context.push_str(&format!("**Comment**: {}\n\n", comment));
        }

        // Inferred role
        context.push_str(&format!("**Inferred Role**: {:?}\n\n", self.table.role));

        // Column information
        context.push_str("### Columns:\n\n");
        let headers = &["Name", "Type", "Nullable", "Semantic Type"];
        let rows: Vec<Vec<String>> = self
            .table
            .columns
            .iter()
            .map(|col| {
                vec![
                    PromptHelpers::escape_markdown(&col.metadata.name),
                    PromptHelpers::escape_markdown(&col.metadata.data_type),
                    if col.metadata.is_nullable {
                        "Yes"
                    } else {
                        "No"
                    }
                    .to_string(),
                    format!("{:?}", col.semantic_type),
                ]
            })
            .collect();

        context.push_str(&PromptHelpers::format_table(headers, &rows));
        context.push('\n');

        // Constraints
        if !self.table.constraints.is_empty() {
            context.push_str("\n### Constraints:\n");
            let constraint_list: Vec<String> = self
                .table
                .constraints
                .iter()
                .map(|c| format!("{:?}: {}", c.constraint_type, c.name))
                .collect();
            context.push_str(&PromptHelpers::format_list(&constraint_list));
            context.push('\n');
        }

        // Indexes
        if !self.table.indexes.is_empty() {
            context.push_str("\n### Indexes:\n");
            let index_list: Vec<String> = self
                .table
                .indexes
                .iter()
                .map(|idx| {
                    format!(
                        "{}{}: [{}]",
                        if idx.is_unique { "UNIQUE " } else { "" },
                        idx.name,
                        idx.columns.join(", ")
                    )
                })
                .collect();
            context.push_str(&PromptHelpers::format_list(&index_list));
            context.push('\n');
        }

        // Note: Relationships are stored separately in EnrichedTableMetadata
        // They would be accessed through a service method, not directly from metadata

        context
    }
}

impl PromptTemplate for ExplainTablePrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_table_context();

        let user_prompt = format!(
            r#"{context}

Based on the schema structure above, please:

1. Explain what this table likely represents (in 1-2 sentences)
2. Describe the table's primary purpose
3. Identify key columns and their significance
4. Cite specific evidence from the schema

Format your response as:

**Purpose**: [Brief explanation of what this table stores]

**Key Observations**:
- [Observation 1 with evidence]
- [Observation 2 with evidence]
- [Observation 3 with evidence]

**Confidence**: [High/Medium/Low] - [Brief justification]

{}"#,
            self.verbosity.suffix()
        );

        vec![
            Message::system(SCHEMA_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain what a database table represents based on its schema structure"
    }
}

/// Prompt for explaining a column's purpose
pub struct ExplainColumnPrompt {
    pub table_name: String,
    pub column: EnrichedColumnMetadata,
    pub related_columns: Vec<EnrichedColumnMetadata>,
    pub verbosity: Verbosity,
}

impl ExplainColumnPrompt {
    pub fn new(
        table_name: String,
        column: EnrichedColumnMetadata,
        related_columns: Vec<EnrichedColumnMetadata>,
    ) -> Self {
        Self {
            table_name,
            column,
            related_columns,
            verbosity: Verbosity::default(),
        }
    }

    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }

    fn format_column_context(&self) -> String {
        let mut context = String::new();

        context.push_str(&format!(
            "## Column: `{}.{}`\n\n",
            self.table_name, self.column.metadata.name
        ));

        // Column details
        context.push_str("### Column Details:\n");
        context.push_str(&format!("- **Type**: {}\n", self.column.metadata.data_type));
        context.push_str(&format!(
            "- **Nullable**: {}\n",
            if self.column.metadata.is_nullable {
                "Yes"
            } else {
                "No"
            }
        ));

        if let Some(default) = &self.column.metadata.default_value {
            context.push_str(&format!("- **Default**: {}\n", default));
        }

        context.push_str(&format!(
            "- **Semantic Type**: {:?}\n",
            self.column.semantic_type
        ));

        if self.column.metadata.is_primary_key {
            context.push_str("- **Primary Key**: Yes\n");
        }

        if self.column.is_foreign_key {
            context.push_str("- **Foreign Key**: Yes\n");
        }

        // Related columns
        if !self.related_columns.is_empty() {
            context.push_str("\n### Related Columns in Same Table:\n");
            let related_list: Vec<String> = self
                .related_columns
                .iter()
                .take(5) // Limit to 5 most relevant
                .map(|col| {
                    format!(
                        "{} ({}, {:?})",
                        col.metadata.name, col.metadata.data_type, col.semantic_type
                    )
                })
                .collect();
            context.push_str(&PromptHelpers::format_list(&related_list));
            context.push('\n');
        }

        context
    }
}

impl PromptTemplate for ExplainColumnPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_column_context();

        let user_prompt = format!(
            r#"{context}

Based on the column details above, please:

1. Explain what this column likely stores
2. Describe its business purpose
3. Note any patterns or conventions in the naming/type
4. Cite specific evidence

Format your response as:

**Purpose**: [Brief explanation of what this column stores]

**Key Details**:
- [Detail 1 with evidence]
- [Detail 2 with evidence]
- [Detail 3 with evidence]

**Confidence**: [High/Medium/Low] - [Brief justification]

{}"#,
            self.verbosity.suffix()
        );

        vec![
            Message::system(SCHEMA_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain what a database column represents and its purpose"
    }
}

/// Prompt for identifying patterns across multiple tables
pub struct IdentifyPatternsPrompt {
    pub tables: Vec<EnrichedTableMetadata>,
}

impl IdentifyPatternsPrompt {
    pub fn new(tables: Vec<EnrichedTableMetadata>) -> Self {
        Self { tables }
    }

    fn format_tables_summary(&self) -> String {
        let mut context = String::new();

        context.push_str("## Database Tables Summary\n\n");

        for table in &self.tables {
            context.push_str(&format!("### `{}`\n", table.metadata.name));
            context.push_str(&format!("- **Role**: {:?}\n", table.role));
            context.push_str(&format!("- **Columns**: {}\n", table.columns.len()));

            // List a few key columns
            let key_columns: Vec<String> = table
                .columns
                .iter()
                .filter(|col| {
                    col.metadata.is_primary_key
                        || col.is_foreign_key
                        || matches!(
                            col.semantic_type,
                            ColumnSemanticType::CreatedTimestamp
                                | ColumnSemanticType::UpdatedTimestamp
                                | ColumnSemanticType::UserTracking
                        )
                })
                .take(5)
                .map(|col| format!("{} ({})", col.metadata.name, col.metadata.data_type))
                .collect();

            if !key_columns.is_empty() {
                context.push_str(&format!("- **Key Columns**: {}\n", key_columns.join(", ")));
            }

            context.push('\n');
        }

        context
    }
}

impl PromptTemplate for IdentifyPatternsPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_tables_summary();

        let user_prompt = format!(
            r#"{context}

Analyze the database schema above and identify:

1. **Naming Conventions**: What patterns do you see in table/column names?
2. **Common Patterns**: Are there recurring column patterns (timestamps, soft deletes, user tracking)?
3. **Schema Organization**: How is the database organized (by domain, by feature, etc.)?
4. **Technology Hints**: What can you infer about the application (audit logging, multi-tenancy, etc.)?

List your findings as clear, evidence-based observations."#
        );

        vec![
            Message::system(SCHEMA_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Identify naming conventions and common patterns across database tables"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::metadata::{ColumnMetadata, IndexMetadata, TableMetadata, TableType};
    use crate::services::schema_snapshot::TableRole;

    #[test]
    fn test_explain_table_prompt() {
        let table = create_test_table();
        let prompt = ExplainTablePrompt::new(table);

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);
        assert_eq!(messages[0].role, crate::ai::types::MessageRole::System);
        assert_eq!(messages[1].role, crate::ai::types::MessageRole::User);

        // Check that context includes table name
        let user_content = &messages[1].content;
        assert!(user_content.contains("users"));
        assert!(user_content.contains("Columns:"));
    }

    #[test]
    fn test_explain_column_prompt() {
        let column = create_test_column("email", "VARCHAR(255)", false);
        let prompt = ExplainColumnPrompt::new("users".to_string(), column, vec![]);

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("users.email"));
        assert!(user_content.contains("VARCHAR(255)"));
    }

    #[test]
    fn test_identify_patterns_prompt() {
        let tables = vec![create_test_table(), create_test_table()];
        let prompt = IdentifyPatternsPrompt::new(tables);

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("Naming Conventions"));
        assert!(user_content.contains("Common Patterns"));
    }

    #[test]
    fn test_prompt_helpers_format_list() {
        let items = vec!["Item 1".to_string(), "Item 2".to_string()];
        let result = PromptHelpers::format_list(&items);

        assert_eq!(result, "- Item 1\n- Item 2");
    }

    #[test]
    fn test_prompt_helpers_format_table() {
        let headers = &["Col1", "Col2"];
        let rows = vec![
            vec!["A".to_string(), "B".to_string()],
            vec!["C".to_string(), "D".to_string()],
        ];

        let result = PromptHelpers::format_table(headers, &rows);

        assert!(result.contains("| Col1 | Col2 |"));
        assert!(result.contains("| --- | --- |"));
        assert!(result.contains("| A | B |"));
        assert!(result.contains("| C | D |"));
    }

    #[test]
    fn test_prompt_helpers_truncate() {
        assert_eq!(PromptHelpers::truncate("short", 10), "short");
        assert_eq!(
            PromptHelpers::truncate("this is a very long text", 10),
            "this is..."
        );
    }

    #[test]
    fn test_prompt_helpers_escape_markdown() {
        let text = "test|with*special_chars[and]brackets";
        let escaped = PromptHelpers::escape_markdown(text);

        assert!(escaped.contains("\\|"));
        assert!(escaped.contains("\\*"));
        assert!(escaped.contains("\\_"));
        assert!(escaped.contains("\\["));
        assert!(escaped.contains("\\]"));
    }

    // Helper functions for tests
    fn create_test_table() -> EnrichedTableMetadata {
        EnrichedTableMetadata {
            metadata: TableMetadata {
                name: "users".to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: Some("User accounts".to_string()),
                row_count: Some(1000),
            },
            role: TableRole::Transactional,
            columns: vec![
                create_test_column("id", "INTEGER", false),
                create_test_column("email", "VARCHAR(255)", false),
                create_test_column("created_at", "TIMESTAMP", false),
            ],
            constraints: vec![],
            indexes: vec![IndexMetadata {
                name: "idx_users_email".to_string(),
                table_name: "users".to_string(),
                columns: vec!["email".to_string()],
                is_unique: true,
                is_primary: false,
            }],
            stats: None,
        }
    }

    fn create_test_column(
        name: &str,
        data_type: &str,
        is_nullable: bool,
    ) -> EnrichedColumnMetadata {
        EnrichedColumnMetadata {
            metadata: ColumnMetadata {
                name: name.to_string(),
                table_name: "users".to_string(),
                data_type: data_type.to_string(),
                is_nullable,
                is_primary_key: name == "id",
                default_value: None,
                comment: None,
                ordinal_position: 1,
            },
            semantic_type: if name == "created_at" {
                ColumnSemanticType::CreatedTimestamp
            } else if name == "id" {
                ColumnSemanticType::PrimaryKey
            } else {
                ColumnSemanticType::Regular
            },
            is_foreign_key: false,
            stats: None,
        }
    }
}
