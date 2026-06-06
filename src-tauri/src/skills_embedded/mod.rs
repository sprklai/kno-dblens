//! Embedded skills compiled into the binary.
//!
//! These skills are always available without external files.

use std::collections::HashMap;

/// Get all embedded skills as (id, content) pairs.
pub fn get_embedded_skills() -> HashMap<String, &'static str> {
    let mut skills = HashMap::new();

    // Query Optimizer skill
    skills.insert(
        "query-optimizer".to_string(),
        include_str!("query_optimizer.md"),
    );

    // Schema Explainer skill
    skills.insert(
        "schema-explainer".to_string(),
        include_str!("schema_explainer.md"),
    );

    // Relationship Mapper skill
    skills.insert(
        "relationship-mapper".to_string(),
        include_str!("relationship_mapper.md"),
    );

    // Security Audit skill
    skills.insert(
        "security-audit".to_string(),
        include_str!("security_audit.md"),
    );

    // Onboarding Generator skill
    skills.insert(
        "onboarding-generator".to_string(),
        include_str!("onboarding_generator.md"),
    );

    // Query Explainer skill
    skills.insert(
        "query-explainer".to_string(),
        include_str!("query_explainer.md"),
    );

    // Query Comparer skill
    skills.insert(
        "query-comparer".to_string(),
        include_str!("query_comparer.md"),
    );

    // Collection Explainer skill (MongoDB)
    skills.insert(
        "collection-explainer".to_string(),
        include_str!("collection_explainer.md"),
    );

    skills
}
