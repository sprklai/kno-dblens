use diesel::prelude::*;
use serde::{Deserialize, Serialize};

use crate::database::schema::{chat_messages, chat_session_tags, chat_sessions, chat_tags};

/// Chat session database model (Queryable)
#[derive(Debug, Clone, Queryable, Selectable, Serialize, Deserialize)]
#[diesel(table_name = chat_sessions)]
pub struct ChatSession {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub model: String,
    pub is_bookmarked: i32,
    pub created_at: String,
    pub updated_at: String,
}

/// New chat session for insertion (Insertable)
#[derive(Debug, Clone, Insertable)]
#[diesel(table_name = chat_sessions)]
pub struct NewChatSession {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub model: String,
    pub is_bookmarked: i32,
    pub created_at: String,
    pub updated_at: String,
}

/// Chat message database model (Queryable)
#[derive(Debug, Clone, Queryable, Selectable, Serialize, Deserialize)]
#[diesel(table_name = chat_messages)]
pub struct ChatMessage {
    pub id: String,
    pub session_id: String,
    pub role: String,
    pub content: String,
    pub created_at: String,
}

/// New chat message for insertion (Insertable)
#[derive(Debug, Clone, Insertable)]
#[diesel(table_name = chat_messages)]
pub struct NewChatMessage {
    pub id: String,
    pub session_id: String,
    pub role: String,
    pub content: String,
    pub created_at: String,
}

/// Chat tag database model (Queryable)
#[derive(Debug, Clone, Queryable, Selectable, Serialize, Deserialize)]
#[diesel(table_name = chat_tags)]
pub struct ChatTag {
    pub id: String,
    pub name: String,
    pub color: String,
    pub created_at: String,
}

/// New chat tag for insertion (Insertable)
#[derive(Debug, Clone, Insertable)]
#[diesel(table_name = chat_tags)]
pub struct NewChatTag {
    pub id: String,
    pub name: String,
    pub color: String,
    pub created_at: String,
}

/// Chat session-tag junction model (Queryable)
#[derive(Debug, Clone, Queryable, Selectable, Serialize, Deserialize, Insertable)]
#[diesel(table_name = chat_session_tags)]
pub struct ChatSessionTag {
    pub session_id: String,
    pub tag_id: String,
}
