pub mod chat;
pub mod collection;
pub mod onboarding;
pub mod query;
pub mod relationship;
pub mod schema;

use crate::ai::types::Message;

/// Trait for prompt templates
pub trait PromptTemplate {
    /// Generate messages for this prompt
    fn render(&self) -> Vec<Message>;

    /// Get a description of what this prompt does
    fn description(&self) -> &str;
}

/// Common prompt helpers
pub struct PromptHelpers;

impl PromptHelpers {
    /// Format a list of items as a bulleted markdown list
    pub fn format_list(items: &[String]) -> String {
        items
            .iter()
            .map(|item| format!("- {}", item))
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// Format a table in markdown
    pub fn format_table(headers: &[&str], rows: &[Vec<String>]) -> String {
        let header_line = format!("| {} |", headers.join(" | "));
        let separator_line = format!(
            "| {} |",
            headers
                .iter()
                .map(|_| "---")
                .collect::<Vec<_>>()
                .join(" | ")
        );

        let row_lines: Vec<String> = rows
            .iter()
            .map(|row| format!("| {} |", row.join(" | ")))
            .collect();

        let mut result = vec![header_line, separator_line];
        result.extend(row_lines);
        result.join("\n")
    }

    /// Truncate text to a maximum length
    pub fn truncate(text: &str, max_length: usize) -> String {
        if text.len() <= max_length {
            text.to_string()
        } else {
            format!("{}...", &text[..max_length.saturating_sub(3)])
        }
    }

    /// Escape special characters for markdown
    pub fn escape_markdown(text: &str) -> String {
        text.replace('|', "\\|")
            .replace('[', "\\[")
            .replace(']', "\\]")
            .replace('*', "\\*")
            .replace('_', "\\_")
    }
}
