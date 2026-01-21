use crate::ai::prompts::{PromptHelpers, PromptTemplate};
use crate::ai::types::Message;
use crate::services::schema_snapshot::{EnrichedTableMetadata, SchemaPattern, TableRole};

/// System prompt for onboarding documentation synthesis
const ONBOARDING_SYSTEM_PROMPT: &str = r#"You are an expert at creating clear, helpful onboarding documentation for databases. Your role is to:

1. Synthesize database schemas into accessible overviews
2. Identify key entities and their relationships
3. Explain common patterns and conventions
4. Provide actionable getting-started guidance
5. Write for new team members who need to understand the database quickly

Guidelines:
- Write in clear, welcoming language
- Start with high-level concepts, then provide details
- Use real examples from the schema
- Organize information logically (overview → key entities → patterns → getting started)
- Make documentation scannable with headers and lists
- Focus on what developers need to know, not exhaustive details
- Be encouraging and helpful in tone"#;

/// Prompt for generating database overview
pub struct GenerateOverviewPrompt {
    pub database_name: String,
    pub table_count: usize,
    pub tables: Vec<EnrichedTableMetadata>,
    pub patterns: Vec<SchemaPattern>,
}

impl GenerateOverviewPrompt {
    pub fn new(
        database_name: String,
        table_count: usize,
        tables: Vec<EnrichedTableMetadata>,
        patterns: Vec<SchemaPattern>,
    ) -> Self {
        Self {
            database_name,
            table_count,
            tables,
            patterns,
        }
    }

    fn format_database_summary(&self) -> String {
        let mut context = String::new();

        context.push_str(&format!("## Database: `{}`\n\n", self.database_name));
        context.push_str(&format!("**Total Tables**: {}\n\n", self.table_count));

        // Table breakdown by role
        context.push_str("### Tables by Role:\n");
        let mut role_counts: std::collections::HashMap<String, usize> =
            std::collections::HashMap::new();

        for table in &self.tables {
            let role_str = format!("{:?}", table.role);
            *role_counts.entry(role_str).or_insert(0) += 1;
        }

        for (role, count) in &role_counts {
            context.push_str(&format!("- {}: {}\n", role, count));
        }
        context.push('\n');

        // Key tables
        context.push_str("### Key Tables:\n");
        let key_tables: Vec<String> = self
            .tables
            .iter()
            .filter(|t| {
                matches!(
                    t.role,
                    TableRole::Transactional | TableRole::Configuration
                )
            })
            .take(10)
            .map(|t| {
                format!(
                    "`{}` ({} columns, {:?})",
                    t.metadata.name,
                    t.columns.len(),
                    t.role
                )
            })
            .collect();

        context.push_str(&PromptHelpers::format_list(&key_tables));
        context.push('\n');

        // Patterns
        if !self.patterns.is_empty() {
            context.push_str("\n### Detected Patterns:\n");
            let pattern_list: Vec<String> = self
                .patterns
                .iter()
                .map(|p| format!("{:?}", p))
                .collect();
            context.push_str(&PromptHelpers::format_list(&pattern_list));
            context.push('\n');
        }

        context
    }
}

impl PromptTemplate for GenerateOverviewPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_database_summary();

        let user_prompt = format!(
            r#"{context}

Create a comprehensive onboarding overview for this database. Structure it as:

# Database Overview: {database_name}

## What This Database Does
[2-3 sentences explaining the database's primary purpose]

## Key Statistics
- Total Tables: {table_count}
- [Any other notable statistics]

## Core Entities
[List and briefly explain the 5-7 most important tables]

## Common Patterns
[Describe naming conventions, timestamp patterns, soft deletes, etc.]

## Getting Started
[Practical tips for developers new to this database]

Write in a friendly, helpful tone. Make it scannable with clear headers."#,
            database_name = self.database_name,
            table_count = self.table_count
        );

        vec![
            Message::system(ONBOARDING_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Generate a comprehensive database overview for onboarding"
    }
}

/// Prompt for identifying key entities
pub struct IdentifyKeyEntitiesPrompt {
    pub tables: Vec<EnrichedTableMetadata>,
}

impl IdentifyKeyEntitiesPrompt {
    pub fn new(tables: Vec<EnrichedTableMetadata>) -> Self {
        Self { tables }
    }

    fn format_tables_with_relationships(&self) -> String {
        let mut context = String::new();

        context.push_str("## Tables with Relationship Counts:\n\n");

        for table in &self.tables {
            let rel_count = 0; // Relationships would be counted from a service method
            let col_count = table.columns.len();

            context.push_str(&format!(
                "### `{}`\n",
                table.metadata.name
            ));
            context.push_str(&format!("- **Columns**: {}\n", col_count));
            context.push_str(&format!("- **Relationships**: {}\n", rel_count));
            context.push_str(&format!("- **Role**: {:?}\n", table.role));

            if let Some(row_count) = table.metadata.row_count {
                context.push_str(&format!("- **Estimated Rows**: {}\n", row_count));
            }

            context.push('\n');
        }

        context
    }
}

impl PromptTemplate for IdentifyKeyEntitiesPrompt {
    fn render(&self) -> Vec<Message> {
        let context = self.format_tables_with_relationships();

        let user_prompt = format!(
            r#"{context}

Identify the 5-7 most important tables in this database. Consider:

1. **Centrality**: Tables with many relationships are likely central
2. **Business Importance**: Transactional tables are often core entities
3. **Data Volume**: Tables with significant data are usually important
4. **Naming**: Tables with simple, domain-relevant names

For each key entity, explain:
- Why it's important
- What it represents
- How it connects to other tables

Format as a prioritized list."#
        );

        vec![
            Message::system(ONBOARDING_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Identify the most important tables in the database"
    }
}

/// Prompt for suggesting exploration paths
pub struct SuggestExplorationPathsPrompt {
    pub database_name: String,
    pub key_tables: Vec<String>,
}

impl SuggestExplorationPathsPrompt {
    pub fn new(database_name: String, key_tables: Vec<String>) -> Self {
        Self {
            database_name,
            key_tables,
        }
    }
}

impl PromptTemplate for SuggestExplorationPathsPrompt {
    fn render(&self) -> Vec<Message> {
        let key_tables_list = PromptHelpers::format_list(&self.key_tables);

        let user_prompt = format!(
            r#"## Database: `{}`

## Key Tables:
{key_tables_list}

Create a guided exploration path for developers new to this database:

1. **Starter Queries**: Suggest 3-4 simple SELECT queries to get familiar
2. **Exploration Sequence**: What order should someone explore tables?
3. **Key Relationships**: Which relationships should they understand first?
4. **Common Use Cases**: What are typical queries developers will write?

Format as a step-by-step guide with example SQL queries where helpful."#,
            self.database_name
        );

        vec![
            Message::system(ONBOARDING_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Suggest paths for exploring and understanding the database"
    }
}

/// Prompt for generating quick start guide
pub struct GenerateQuickStartPrompt {
    pub database_name: String,
    pub database_type: String,
    pub key_insights: String,
}

impl GenerateQuickStartPrompt {
    pub fn new(database_name: String, database_type: String, key_insights: String) -> Self {
        Self {
            database_name,
            database_type,
            key_insights,
        }
    }
}

impl PromptTemplate for GenerateQuickStartPrompt {
    fn render(&self) -> Vec<Message> {
        let user_prompt = format!(
            r#"## Database: `{}` (Type: {})

## Key Insights:
{}

Create a practical quick start guide for developers. Include:

# Quick Start Guide

## Prerequisites
[What do developers need to access this database?]

## First Steps
1. [Step-by-step instructions for initial exploration]
2. ...

## Common Queries
[3-5 useful queries developers will need frequently]

## Important Notes
[Any gotchas, constraints, or important patterns to know]

## Next Steps
[Where to go from here]

Keep it practical and action-oriented."#,
            self.database_name, self.database_type, self.key_insights
        );

        vec![
            Message::system(ONBOARDING_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Generate a quick start guide for developers"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::metadata::{TableMetadata, TableType};
    use crate::services::schema_snapshot::EnrichedColumnMetadata;

    #[test]
    fn test_generate_overview_prompt() {
        let tables = vec![create_test_table("users"), create_test_table("posts")];
        let patterns = vec![SchemaPattern::SoftDeletes];

        let prompt = GenerateOverviewPrompt::new(
            "test_db".to_string(),
            2,
            tables,
            patterns,
        );

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains("test_db"));
        assert!(user_content.contains("Total Tables: 2"));
        assert!(user_content.contains("Key Statistics"));
    }

    #[test]
    fn test_identify_key_entities_prompt() {
        let tables = vec![create_test_table("users"), create_test_table("posts")];

        let prompt = IdentifyKeyEntitiesPrompt::new(tables);

        let messages = prompt.render();

        let user_content = &messages[1].content;
        assert!(user_content.contains("users"));
        assert!(user_content.contains("Columns"));
        assert!(user_content.contains("Relationships"));
    }

    #[test]
    fn test_suggest_exploration_paths_prompt() {
        let key_tables = vec!["users".to_string(), "posts".to_string()];

        let prompt = SuggestExplorationPathsPrompt::new("test_db".to_string(), key_tables);

        let messages = prompt.render();

        let user_content = &messages[1].content;
        assert!(user_content.contains("Starter Queries"));
        assert!(user_content.contains("Exploration Sequence"));
        assert!(user_content.contains("users"));
    }

    #[test]
    fn test_generate_quick_start_prompt() {
        let prompt = GenerateQuickStartPrompt::new(
            "test_db".to_string(),
            "SQLite".to_string(),
            "User-centric database".to_string(),
        );

        let messages = prompt.render();

        let user_content = &messages[1].content;
        assert!(user_content.contains("Quick Start Guide"));
        assert!(user_content.contains("Prerequisites"));
        assert!(user_content.contains("SQLite"));
    }

    fn create_test_table(name: &str) -> EnrichedTableMetadata {
        EnrichedTableMetadata {
            metadata: TableMetadata {
                name: name.to_string(),
                schema: None,
                table_type: TableType::Table,
                comment: None,
                row_count: Some(100),
            },
            role: TableRole::Transactional,
            columns: vec![],
            constraints: vec![],
            indexes: vec![],
            stats: None,
        }
    }
}
