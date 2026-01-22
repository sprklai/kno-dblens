use chrono::Utc;
use diesel::prelude::*;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::database::error::DbError;
use crate::database::models::chat::{
    ChatMessage, ChatSession, ChatSessionTag, ChatTag, NewChatMessage, NewChatSession, NewChatTag,
};
use crate::database::schema::{chat_messages, chat_session_tags, chat_sessions, chat_tags};
use crate::database::DbPool;

/// Chat session with messages and tags
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatSessionWithDetails {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub model: String,
    pub is_bookmarked: bool,
    pub created_at: String,
    pub updated_at: String,
    pub messages: Vec<ChatMessageData>,
    pub tags: Vec<ChatTagData>,
}

/// Chat message data
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessageData {
    pub id: String,
    pub role: String,
    pub content: String,
    pub created_at: String,
}

/// Chat tag data
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatTagData {
    pub id: String,
    pub name: String,
    pub color: String,
}

/// Chat session summary for list view
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatSessionSummary {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub model: String,
    pub is_bookmarked: bool,
    pub created_at: String,
    pub updated_at: String,
    pub message_count: i64,
    pub tags: Vec<ChatTagData>,
}

/// Chat store service
pub struct ChatStore {
    db_pool: DbPool,
}

impl ChatStore {
    /// Create a new chat store
    pub fn new(db_pool: DbPool) -> Self {
        Self { db_pool }
    }

    /// Create a new chat session
    pub fn create_session(
        &self,
        workspace_id: &str,
        title: &str,
        model: &str,
    ) -> Result<ChatSession, DbError> {
        let mut conn = self.db_pool.get()?;
        let now = Utc::now().to_rfc3339();

        let new_session = NewChatSession {
            id: Uuid::new_v4().to_string(),
            workspace_id: workspace_id.to_string(),
            title: title.to_string(),
            model: model.to_string(),
            is_bookmarked: 0,
            created_at: now.clone(),
            updated_at: now,
        };

        diesel::insert_into(chat_sessions::table)
            .values(&new_session)
            .execute(&mut conn)?;

        chat_sessions::table
            .find(&new_session.id)
            .first(&mut conn)
            .map_err(|e| e.into())
    }

    /// Get a chat session by ID with messages and tags
    pub fn get_session_with_details(
        &self,
        session_id: &str,
    ) -> Result<ChatSessionWithDetails, DbError> {
        let mut conn = self.db_pool.get()?;

        let session: ChatSession = chat_sessions::table
            .find(session_id)
            .first(&mut conn)?;

        let messages: Vec<ChatMessage> = chat_messages::table
            .filter(chat_messages::session_id.eq(session_id))
            .order(chat_messages::created_at.asc())
            .load(&mut conn)?;

        let tag_ids: Vec<String> = chat_session_tags::table
            .filter(chat_session_tags::session_id.eq(session_id))
            .select(chat_session_tags::tag_id)
            .load(&mut conn)?;

        let tags: Vec<ChatTag> = if tag_ids.is_empty() {
            vec![]
        } else {
            chat_tags::table
                .filter(chat_tags::id.eq_any(&tag_ids))
                .load(&mut conn)?
        };

        Ok(ChatSessionWithDetails {
            id: session.id,
            workspace_id: session.workspace_id,
            title: session.title,
            model: session.model,
            is_bookmarked: session.is_bookmarked != 0,
            created_at: session.created_at,
            updated_at: session.updated_at,
            messages: messages
                .into_iter()
                .map(|m| ChatMessageData {
                    id: m.id,
                    role: m.role,
                    content: m.content,
                    created_at: m.created_at,
                })
                .collect(),
            tags: tags
                .into_iter()
                .map(|t| ChatTagData {
                    id: t.id,
                    name: t.name,
                    color: t.color,
                })
                .collect(),
        })
    }

    /// List chat sessions for a workspace
    pub fn list_sessions(
        &self,
        workspace_id: &str,
        search_query: Option<&str>,
        bookmarked_only: bool,
        tag_ids: Option<Vec<String>>,
    ) -> Result<Vec<ChatSessionSummary>, DbError> {
        let mut conn = self.db_pool.get()?;

        let mut query = chat_sessions::table
            .filter(chat_sessions::workspace_id.eq(workspace_id))
            .into_boxed();

        if bookmarked_only {
            query = query.filter(chat_sessions::is_bookmarked.eq(1));
        }

        if let Some(search) = search_query {
            if !search.is_empty() {
                let pattern = format!("%{}%", search);
                query = query.filter(chat_sessions::title.like(pattern));
            }
        }

        let sessions: Vec<ChatSession> = query
            .order(chat_sessions::updated_at.desc())
            .load(&mut conn)?;

        // Filter by tags if specified
        let sessions = if let Some(filter_tag_ids) = tag_ids {
            if filter_tag_ids.is_empty() {
                sessions
            } else {
                let session_ids_with_tags: Vec<String> = chat_session_tags::table
                    .filter(chat_session_tags::tag_id.eq_any(&filter_tag_ids))
                    .select(chat_session_tags::session_id)
                    .distinct()
                    .load(&mut conn)?;

                sessions
                    .into_iter()
                    .filter(|s| session_ids_with_tags.contains(&s.id))
                    .collect()
            }
        } else {
            sessions
        };

        // Get message counts and tags for each session
        let mut summaries = Vec::new();
        for session in sessions {
            let message_count: i64 = chat_messages::table
                .filter(chat_messages::session_id.eq(&session.id))
                .count()
                .get_result(&mut conn)?;

            let tag_ids: Vec<String> = chat_session_tags::table
                .filter(chat_session_tags::session_id.eq(&session.id))
                .select(chat_session_tags::tag_id)
                .load(&mut conn)?;

            let tags: Vec<ChatTag> = if tag_ids.is_empty() {
                vec![]
            } else {
                chat_tags::table
                    .filter(chat_tags::id.eq_any(&tag_ids))
                    .load(&mut conn)?
            };

            summaries.push(ChatSessionSummary {
                id: session.id,
                workspace_id: session.workspace_id,
                title: session.title,
                model: session.model,
                is_bookmarked: session.is_bookmarked != 0,
                created_at: session.created_at,
                updated_at: session.updated_at,
                message_count,
                tags: tags
                    .into_iter()
                    .map(|t| ChatTagData {
                        id: t.id,
                        name: t.name,
                        color: t.color,
                    })
                    .collect(),
            });
        }

        Ok(summaries)
    }

    /// Add a message to a session
    pub fn add_message(
        &self,
        session_id: &str,
        role: &str,
        content: &str,
    ) -> Result<ChatMessage, DbError> {
        let mut conn = self.db_pool.get()?;
        let now = Utc::now().to_rfc3339();

        let new_message = NewChatMessage {
            id: Uuid::new_v4().to_string(),
            session_id: session_id.to_string(),
            role: role.to_string(),
            content: content.to_string(),
            created_at: now.clone(),
        };

        diesel::insert_into(chat_messages::table)
            .values(&new_message)
            .execute(&mut conn)?;

        // Update session's updated_at
        diesel::update(chat_sessions::table.find(session_id))
            .set(chat_sessions::updated_at.eq(&now))
            .execute(&mut conn)?;

        chat_messages::table
            .find(&new_message.id)
            .first(&mut conn)
            .map_err(|e| e.into())
    }

    /// Update session title
    pub fn update_session_title(
        &self,
        session_id: &str,
        title: &str,
    ) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;
        let now = Utc::now().to_rfc3339();

        diesel::update(chat_sessions::table.find(session_id))
            .set((
                chat_sessions::title.eq(title),
                chat_sessions::updated_at.eq(&now),
            ))
            .execute(&mut conn)?;

        Ok(())
    }

    /// Toggle bookmark status
    pub fn toggle_bookmark(&self, session_id: &str) -> Result<bool, DbError> {
        let mut conn = self.db_pool.get()?;

        let session: ChatSession = chat_sessions::table
            .find(session_id)
            .first(&mut conn)?;

        let new_status = if session.is_bookmarked == 0 { 1 } else { 0 };

        diesel::update(chat_sessions::table.find(session_id))
            .set(chat_sessions::is_bookmarked.eq(new_status))
            .execute(&mut conn)?;

        Ok(new_status != 0)
    }

    /// Delete a chat session
    pub fn delete_session(&self, session_id: &str) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        // Messages and tags are cascade deleted
        diesel::delete(chat_sessions::table.find(session_id))
            .execute(&mut conn)?;

        Ok(())
    }

    // ===== Tags Management =====

    /// Create a new tag
    pub fn create_tag(&self, name: &str, color: &str) -> Result<ChatTag, DbError> {
        let mut conn = self.db_pool.get()?;
        let now = Utc::now().to_rfc3339();

        let new_tag = NewChatTag {
            id: Uuid::new_v4().to_string(),
            name: name.to_string(),
            color: color.to_string(),
            created_at: now,
        };

        diesel::insert_into(chat_tags::table)
            .values(&new_tag)
            .execute(&mut conn)?;

        chat_tags::table
            .find(&new_tag.id)
            .first(&mut conn)
            .map_err(|e| e.into())
    }

    /// List all tags
    pub fn list_tags(&self) -> Result<Vec<ChatTag>, DbError> {
        let mut conn = self.db_pool.get()?;

        chat_tags::table
            .order(chat_tags::name.asc())
            .load(&mut conn)
            .map_err(|e| e.into())
    }

    /// Delete a tag
    pub fn delete_tag(&self, tag_id: &str) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        // Junction table entries are cascade deleted
        diesel::delete(chat_tags::table.find(tag_id))
            .execute(&mut conn)?;

        Ok(())
    }

    /// Add a tag to a session
    pub fn add_tag_to_session(&self, session_id: &str, tag_id: &str) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        let session_tag = ChatSessionTag {
            session_id: session_id.to_string(),
            tag_id: tag_id.to_string(),
        };

        diesel::insert_or_ignore_into(chat_session_tags::table)
            .values(&session_tag)
            .execute(&mut conn)?;

        Ok(())
    }

    /// Remove a tag from a session
    pub fn remove_tag_from_session(&self, session_id: &str, tag_id: &str) -> Result<(), DbError> {
        let mut conn = self.db_pool.get()?;

        diesel::delete(
            chat_session_tags::table
                .filter(chat_session_tags::session_id.eq(session_id))
                .filter(chat_session_tags::tag_id.eq(tag_id)),
        )
        .execute(&mut conn)?;

        Ok(())
    }
}
