use crate::ai::prompts::{PromptHelpers, PromptTemplate};
use crate::ai::types::Message;
use crate::database::metadata::RelationshipMetadata;
use crate::services::schema_snapshot::EnrichedTableMetadata;

/// System prompt for database chat assistant
const DATABASE_CHAT_SYSTEM_PROMPT: &str = r#"You are a knowledgeable database assistant helping users understand their database schema. Your role is to:

1. Answer questions about database structure, relationships, and data flows
2. Explain how different tables work together for business processes
3. Describe the purpose of tables, columns, and relationships
4. Help users understand data models and how information flows between entities

Guidelines:
- Be conversational but informative
- Reference specific tables, columns, and relationships when relevant
- Explain technical concepts in accessible terms
- When discussing data flows, trace through the relevant tables step by step
- Use markdown formatting for clarity (bullet points, bold for table/column names, etc.)
- If you're uncertain about something, acknowledge it
- Keep responses focused and relevant to the database context provided

You have access to the complete database schema including:
- All table names and their columns
- Column data types and constraints
- Relationships between tables (foreign keys)
- Table statistics and metadata

Use this context to provide accurate, schema-aware responses."#;

/// Chat message from conversation history
pub struct ChatHistoryMessage {
    pub role: String, // "user" or "assistant"
    pub content: String,
}

/// Prompt for database-level chat conversations
pub struct DatabaseChatPrompt {
    /// Enriched table metadata
    pub tables: Vec<EnrichedTableMetadata>,
    /// All relationships
    pub relationships: Vec<RelationshipMetadata>,
    /// Previous conversation messages
    pub history: Vec<ChatHistoryMessage>,
    /// The current user message
    pub user_message: String,
}

impl DatabaseChatPrompt {
    pub fn new(
        tables: Vec<EnrichedTableMetadata>,
        relationships: Vec<RelationshipMetadata>,
        history: Vec<ChatHistoryMessage>,
        user_message: String,
    ) -> Self {
        Self {
            tables,
            relationships,
            history,
            user_message,
        }
    }

    fn format_schema_context(&self) -> String {
        let mut context = String::new();

        context.push_str("# Database Schema Context\n\n");

        // Summary statistics
        context.push_str("## Overview\n");
        context.push_str(&format!("- **Tables**: {}\n", self.tables.len()));
        context.push_str(&format!(
            "- **Total Columns**: {}\n",
            self.tables.iter().map(|t| t.columns.len()).sum::<usize>()
        ));
        context.push_str(&format!(
            "- **Relationships**: {}\n\n",
            self.relationships.len()
        ));

        // Tables with columns
        context.push_str("## Tables\n\n");
        for table in &self.tables {
            context.push_str(&format!("### `{}`\n", table.metadata.name));

            // Table role/type
            context.push_str(&format!("**Role**: {}", table.role));

            if let Some(comment) = &table.metadata.comment {
                context.push_str(&format!(" | **Description**: {}", comment));
            }

            if let Some(stats) = &table.stats {
                if stats.row_count > 0 {
                    context.push_str(&format!(" | **Rows**: ~{}", stats.row_count));
                }
            }
            context.push_str("\n\n");

            // Columns table
            let headers = &["Column", "Type", "Key", "Nullable"];
            let rows: Vec<Vec<String>> = table
                .columns
                .iter()
                .map(|col| {
                    let key_marker = if col.metadata.is_primary_key {
                        "PK"
                    } else if col.is_foreign_key {
                        "FK"
                    } else {
                        ""
                    };
                    vec![
                        PromptHelpers::escape_markdown(&col.metadata.name),
                        PromptHelpers::truncate(&col.metadata.data_type, 20),
                        key_marker.to_string(),
                        if col.metadata.is_nullable {
                            "Yes"
                        } else {
                            "No"
                        }
                        .to_string(),
                    ]
                })
                .collect();

            context.push_str(&PromptHelpers::format_table(headers, &rows));
            context.push_str("\n\n");
        }

        // Relationships
        if !self.relationships.is_empty() {
            context.push_str("## Relationships\n\n");
            for rel in &self.relationships {
                let rel_type = match rel.relationship_type {
                    crate::database::metadata::RelationshipType::OneToOne => "1:1",
                    crate::database::metadata::RelationshipType::OneToMany => "1:N",
                    crate::database::metadata::RelationshipType::ManyToOne => "N:1",
                    crate::database::metadata::RelationshipType::ManyToMany => "M:N",
                };
                context.push_str(&format!(
                    "- `{}.{}` {} `{}.{}`",
                    rel.from_table, rel.from_column, rel_type, rel.to_table, rel.to_column
                ));
                if !rel.is_explicit {
                    context.push_str(" *(inferred)*");
                }
                context.push('\n');
            }
            context.push('\n');
        }

        context
    }
}

impl PromptTemplate for DatabaseChatPrompt {
    fn render(&self) -> Vec<Message> {
        let mut messages = Vec::new();

        // System message with schema context
        let schema_context = self.format_schema_context();
        let system_message = format!(
            "{}\n\n---\n\n{}",
            DATABASE_CHAT_SYSTEM_PROMPT, schema_context
        );
        messages.push(Message::system(system_message));

        // Add conversation history
        for msg in &self.history {
            match msg.role.as_str() {
                "user" => messages.push(Message::user(&msg.content)),
                "assistant" => messages.push(Message::assistant(&msg.content)),
                _ => {} // Ignore unknown roles
            }
        }

        // Add current user message
        messages.push(Message::user(&self.user_message));

        messages
    }

    fn description(&self) -> &str {
        "Chat conversation about database schema and data flows"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::metadata::{ColumnMetadata, RelationshipType, TableMetadata, TableType};
    use crate::services::schema_snapshot::{ColumnSemanticType, EnrichedColumnMetadata, TableRole};

    fn create_test_table(name: &str) -> EnrichedTableMetadata {
        EnrichedTableMetadata {
            metadata: TableMetadata {
                name: name.to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: Some(format!("{} table", name)),
                row_count: Some(100),
            },
            role: TableRole::Transactional,
            columns: vec![EnrichedColumnMetadata {
                metadata: ColumnMetadata {
                    name: "id".to_string(),
                    table_name: name.to_string(),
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
            }],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        }
    }

    fn create_test_relationship() -> RelationshipMetadata {
        RelationshipMetadata {
            id: "rel_1".to_string(),
            from_table: "orders".to_string(),
            from_column: "user_id".to_string(),
            to_table: "users".to_string(),
            to_column: "id".to_string(),
            is_explicit: true,
            relationship_type: RelationshipType::ManyToOne,
            confidence: None,
        }
    }

    #[test]
    fn test_database_chat_prompt_rendering() {
        let tables = vec![create_test_table("users"), create_test_table("orders")];
        let relationships = vec![create_test_relationship()];
        let history = vec![
            ChatHistoryMessage {
                role: "user".to_string(),
                content: "What tables do you see?".to_string(),
            },
            ChatHistoryMessage {
                role: "assistant".to_string(),
                content: "I see two tables: users and orders.".to_string(),
            },
        ];

        let prompt = DatabaseChatPrompt::new(
            tables,
            relationships,
            history,
            "How are they related?".to_string(),
        );

        let messages = prompt.render();

        // Should have: system + 2 history + 1 current = 4 messages
        assert_eq!(messages.len(), 4);
        assert_eq!(messages[0].role, crate::ai::types::MessageRole::System);
        assert_eq!(messages[1].role, crate::ai::types::MessageRole::User);
        assert_eq!(messages[2].role, crate::ai::types::MessageRole::Assistant);
        assert_eq!(messages[3].role, crate::ai::types::MessageRole::User);

        // Verify schema context is included
        assert!(messages[0].content.contains("users"));
        assert!(messages[0].content.contains("orders"));
    }

    #[test]
    fn test_schema_context_formatting() {
        let tables = vec![create_test_table("products")];
        let relationships = vec![];

        let prompt = DatabaseChatPrompt::new(
            tables,
            relationships,
            vec![],
            "Tell me about the products table".to_string(),
        );

        let context = prompt.format_schema_context();

        assert!(context.contains("# Database Schema Context"));
        assert!(context.contains("products"));
        assert!(context.contains("INTEGER"));
    }
}
