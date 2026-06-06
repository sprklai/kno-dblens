use crate::ai::prompts::PromptTemplate;
use crate::ai::types::Message;
use crate::ai::verbosity::Verbosity;

/// System prompt for query explanation
const QUERY_SYSTEM_PROMPT: &str = r#"You are an expert at explaining SQL queries in clear, business-friendly language. Your role is to:

1. Parse and understand SQL query structure
2. Explain what the query does in plain English
3. Describe the query's business purpose
4. Identify performance considerations
5. Explain expected behavior and edge cases

Guidelines:
- Explain in business terms: "This query finds all active users who..."
- Break down complex queries into logical steps
- Highlight joins, filters, aggregations clearly
- Note potential performance issues (missing indexes, N+1 patterns)
- Mention edge cases (empty results, NULL handling)
- Be concise but thorough"#;

/// Prompt for explaining a SQL query
pub struct ExplainQueryPrompt {
    pub sql: String,
    pub context: Option<String>,
    pub verbosity: Verbosity,
}

impl ExplainQueryPrompt {
    pub fn new(sql: String, context: Option<String>) -> Self {
        Self {
            sql,
            context,
            verbosity: Verbosity::default(),
        }
    }

    pub fn with_verbosity(mut self, verbosity: Verbosity) -> Self {
        self.verbosity = verbosity;
        self
    }
}

impl PromptTemplate for ExplainQueryPrompt {
    fn render(&self) -> Vec<Message> {
        let mut user_prompt = String::new();

        user_prompt.push_str("## SQL Query to Explain:\n\n");
        user_prompt.push_str("```sql\n");
        user_prompt.push_str(&self.sql);
        user_prompt.push_str("\n```\n\n");

        if let Some(ctx) = &self.context {
            user_prompt.push_str("## Additional Context:\n");
            user_prompt.push_str(ctx);
            user_prompt.push_str("\n\n");
        }

        user_prompt.push_str(
            r#"Please explain this query:

1. **What it does**: Describe in plain English what this query retrieves
2. **Query structure**: Break down the main components (SELECT, FROM, WHERE, JOIN, etc.)
3. **Business purpose**: What business question does this answer?
4. **Expected results**: What kind of data will be returned?
5. **Performance notes**: Any potential performance considerations?

Keep explanations clear and accessible to non-technical stakeholders.

"#,
        );

        // Add verbosity suffix
        user_prompt.push_str(self.verbosity.suffix());

        vec![
            Message::system(QUERY_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain what a SQL query does in plain English"
    }
}

/// Prompt for comparing two SQL queries
pub struct CompareQueriesPrompt {
    pub query1: String,
    pub query2: String,
    pub label1: Option<String>,
    pub label2: Option<String>,
}

impl CompareQueriesPrompt {
    pub fn new(
        query1: String,
        query2: String,
        label1: Option<String>,
        label2: Option<String>,
    ) -> Self {
        Self {
            query1,
            query2,
            label1,
            label2,
        }
    }
}

impl PromptTemplate for CompareQueriesPrompt {
    fn render(&self) -> Vec<Message> {
        let label1 = self.label1.as_deref().unwrap_or("Query 1");
        let label2 = self.label2.as_deref().unwrap_or("Query 2");

        let user_prompt = format!(
            r#"## {} (Original):

```sql
{}
```

## {} (Modified):

```sql
{}
```

Please compare these two queries:

1. **Structural Differences**: What changed in the SQL structure?
2. **Semantic Differences**: How do the results differ?
3. **Performance Impact**: Will one query be faster/slower?
4. **Behavior Changes**: Are there any changes in edge cases or NULL handling?
5. **Recommendation**: Which query is better and why?

Provide a clear comparison highlighting the key differences."#,
            label1, self.query1, label2, self.query2
        );

        vec![
            Message::system(QUERY_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Compare two SQL queries and explain their differences"
    }
}

/// Prompt for identifying query optimization opportunities
pub struct OptimizeQueryPrompt {
    pub sql: String,
    pub schema_context: Option<String>,
}

impl OptimizeQueryPrompt {
    pub fn new(sql: String, schema_context: Option<String>) -> Self {
        Self {
            sql,
            schema_context,
        }
    }
}

impl PromptTemplate for OptimizeQueryPrompt {
    fn render(&self) -> Vec<Message> {
        let mut user_prompt = String::new();

        user_prompt.push_str("## SQL Query:\n\n");
        user_prompt.push_str("```sql\n");
        user_prompt.push_str(&self.sql);
        user_prompt.push_str("\n```\n\n");

        if let Some(schema) = &self.schema_context {
            user_prompt.push_str("## Schema Context:\n");
            user_prompt.push_str(schema);
            user_prompt.push_str("\n\n");
        }

        user_prompt.push_str(
            r#"Analyze this query for optimization opportunities:

1. **Performance Issues**: Identify potential bottlenecks
2. **Missing Indexes**: Suggest indexes that would help
3. **Query Rewrite**: Are there more efficient ways to write this?
4. **Best Practices**: Any SQL anti-patterns to avoid?

Provide actionable suggestions with explanations."#,
        );

        vec![
            Message::system(QUERY_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Identify optimization opportunities for a SQL query"
    }
}

/// Prompt for explaining query results
pub struct ExplainQueryResultsPrompt {
    pub sql: String,
    pub result_count: usize,
    pub sample_results: Option<String>,
}

impl ExplainQueryResultsPrompt {
    pub fn new(sql: String, result_count: usize, sample_results: Option<String>) -> Self {
        Self {
            sql,
            result_count,
            sample_results,
        }
    }
}

impl PromptTemplate for ExplainQueryResultsPrompt {
    fn render(&self) -> Vec<Message> {
        let mut user_prompt = String::new();

        user_prompt.push_str("## SQL Query:\n\n");
        user_prompt.push_str("```sql\n");
        user_prompt.push_str(&self.sql);
        user_prompt.push_str("\n```\n\n");

        user_prompt.push_str(&format!(
            "## Query Results:\n- **Row Count**: {}\n\n",
            self.result_count
        ));

        if let Some(sample) = &self.sample_results {
            user_prompt.push_str("### Sample Data:\n");
            user_prompt.push_str(sample);
            user_prompt.push_str("\n\n");
        }

        user_prompt.push_str(
            r#"Based on the query and results:

1. **Interpretation**: What do these results tell us?
2. **Data Patterns**: Are there any notable patterns in the results?
3. **Completeness**: Does the result count seem reasonable?
4. **Next Steps**: What follow-up questions might be useful?

Provide insights about what the query results reveal."#,
        );

        vec![
            Message::system(QUERY_SYSTEM_PROMPT),
            Message::user(user_prompt),
        ]
    }

    fn description(&self) -> &str {
        "Explain and interpret query results"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_explain_query_prompt() {
        let sql = "SELECT * FROM users WHERE created_at > '2024-01-01'".to_string();
        let prompt = ExplainQueryPrompt::new(sql.clone(), None);

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);
        assert_eq!(messages[0].role, crate::ai::types::MessageRole::System);
        assert_eq!(messages[1].role, crate::ai::types::MessageRole::User);

        let user_content = &messages[1].content;
        assert!(user_content.contains(&sql));
        assert!(user_content.contains("What it does"));
    }

    #[test]
    fn test_explain_query_prompt_with_context() {
        let sql = "SELECT COUNT(*) FROM orders".to_string();
        let context = "This is for a monthly report".to_string();
        let prompt = ExplainQueryPrompt::new(sql, Some(context.clone()));

        let messages = prompt.render();

        let user_content = &messages[1].content;
        assert!(user_content.contains(&context));
        assert!(user_content.contains("Additional Context"));
    }

    #[test]
    fn test_compare_queries_prompt() {
        let query1 = "SELECT * FROM users".to_string();
        let query2 = "SELECT id, email FROM users WHERE active = 1".to_string();

        let prompt = CompareQueriesPrompt::new(
            query1.clone(),
            query2.clone(),
            Some("Before".to_string()),
            Some("After".to_string()),
        );

        let messages = prompt.render();

        assert_eq!(messages.len(), 2);

        let user_content = &messages[1].content;
        assert!(user_content.contains(&query1));
        assert!(user_content.contains(&query2));
        assert!(user_content.contains("Before"));
        assert!(user_content.contains("After"));
        assert!(user_content.contains("Structural Differences"));
    }

    #[test]
    fn test_optimize_query_prompt() {
        let sql = "SELECT * FROM users WHERE email LIKE '%@example.com'".to_string();
        let prompt = OptimizeQueryPrompt::new(sql.clone(), None);

        let messages = prompt.render();

        let user_content = &messages[1].content;
        assert!(user_content.contains(&sql));
        assert!(user_content.contains("Performance Issues"));
        assert!(user_content.contains("Missing Indexes"));
    }

    #[test]
    fn test_explain_query_results_prompt() {
        let sql = "SELECT COUNT(*) FROM users".to_string();
        let sample = "count: 1500".to_string();

        let prompt = ExplainQueryResultsPrompt::new(sql.clone(), 1, Some(sample.clone()));

        let messages = prompt.render();

        let user_content = &messages[1].content;
        assert!(user_content.contains(&sql));
        assert!(user_content.contains("**Row Count**: 1"));
        assert!(user_content.contains(&sample));
    }
}
