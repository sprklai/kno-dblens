use futures::StreamExt;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};

use crate::ai::prompts::chat::{ChatHistoryMessage, DatabaseChatPrompt};
use crate::ai::prompts::PromptTemplate;
use crate::ai::providers::create_provider_from_db;
use crate::ai::types::{CompletionRequest, Message};
use crate::database::connection_manager::ConnectionManager;
use crate::database::models::chat::ChatTag;
use crate::database::DbPool;
use crate::services::chat_store::{ChatSessionSummary, ChatSessionWithDetails, ChatStore};
use crate::services::introspection::IntrospectionService;
use crate::services::settings::get_settings;
use crate::services::workspace::WorkspaceManager;

/// Chat history message from frontend
#[derive(Debug, Serialize, Deserialize)]
pub struct ChatMessageInput {
    pub role: String,
    pub content: String,
}

/// Streaming chunk payload sent to frontend
#[derive(Clone, Serialize)]
pub struct ChatStreamChunk {
    pub content: String,
    pub is_final: bool,
}

/// Available LLM models for chat
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AvailableModel {
    pub id: String,
    pub name: String,
    pub provider: String,
}

/// Get available LLM models
#[tauri::command]
pub fn get_available_models_command() -> Vec<AvailableModel> {
    vec![
        AvailableModel {
            id: "openai/gpt-4o".to_string(),
            name: "GPT-4o".to_string(),
            provider: "OpenAI".to_string(),
        },
        AvailableModel {
            id: "openai/gpt-4".to_string(),
            name: "GPT-4".to_string(),
            provider: "OpenAI".to_string(),
        },
        AvailableModel {
            id: "openai/gpt-3.5-turbo".to_string(),
            name: "GPT-3.5 Turbo".to_string(),
            provider: "OpenAI".to_string(),
        },
        AvailableModel {
            id: "anthropic/claude-sonnet-4.5".to_string(),
            name: "Claude Sonnet 4.5".to_string(),
            provider: "Anthropic".to_string(),
        },
        AvailableModel {
            id: "anthropic/claude-haiku-4.5".to_string(),
            name: "Claude Haiku 4.5".to_string(),
            provider: "Anthropic".to_string(),
        },
        AvailableModel {
            id: "anthropic/claude-opus-4.5".to_string(),
            name: "Claude Opus 4.5".to_string(),
            provider: "Anthropic".to_string(),
        },
        AvailableModel {
            id: "google/gemini-2-flash".to_string(),
            name: "Gemini 2 Flash".to_string(),
            provider: "Google".to_string(),
        },
        AvailableModel {
            id: "google/gemini-3-flash".to_string(),
            name: "Gemini 3 Flash".to_string(),
            provider: "Google".to_string(),
        },
        AvailableModel {
            id: "xai/grok-code-fast-1".to_string(),
            name: "Grok Code Fast".to_string(),
            provider: "xAI".to_string(),
        },
    ]
}

/// Create a new chat session
#[tauri::command]
pub fn create_chat_session_command(
    workspace_id: String,
    model: String,
    pool: State<'_, DbPool>,
) -> Result<ChatSessionWithDetails, String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    let session = chat_store
        .create_session(&workspace_id, "New Chat", &model)
        .map_err(|e| format!("Failed to create session: {}", e))?;

    chat_store
        .get_session_with_details(&session.id)
        .map_err(|e| format!("Failed to get session details: {}", e))
}

/// Get a chat session with details
#[tauri::command]
pub fn get_chat_session_command(
    session_id: String,
    pool: State<'_, DbPool>,
) -> Result<ChatSessionWithDetails, String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .get_session_with_details(&session_id)
        .map_err(|e| format!("Failed to get session: {}", e))
}

/// List chat sessions for a workspace
#[tauri::command]
pub fn list_chat_sessions_command(
    workspace_id: String,
    search_query: Option<String>,
    bookmarked_only: bool,
    tag_ids: Option<Vec<String>>,
    pool: State<'_, DbPool>,
) -> Result<Vec<ChatSessionSummary>, String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .list_sessions(
            &workspace_id,
            search_query.as_deref(),
            bookmarked_only,
            tag_ids,
        )
        .map_err(|e| format!("Failed to list sessions: {}", e))
}

/// Delete a chat session
#[tauri::command]
pub fn delete_chat_session_command(
    session_id: String,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .delete_session(&session_id)
        .map_err(|e| format!("Failed to delete session: {}", e))
}

/// Toggle bookmark status
#[tauri::command]
pub fn toggle_chat_bookmark_command(
    session_id: String,
    pool: State<'_, DbPool>,
) -> Result<bool, String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .toggle_bookmark(&session_id)
        .map_err(|e| format!("Failed to toggle bookmark: {}", e))
}

/// Update chat session title
#[tauri::command]
pub fn update_chat_title_command(
    session_id: String,
    title: String,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .update_session_title(&session_id, &title)
        .map_err(|e| format!("Failed to update title: {}", e))
}

// ===== Tags Management =====

/// Create a new tag
#[tauri::command]
pub fn create_chat_tag_command(
    name: String,
    color: String,
    pool: State<'_, DbPool>,
) -> Result<ChatTag, String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .create_tag(&name, &color)
        .map_err(|e| format!("Failed to create tag: {}", e))
}

/// List all tags
#[tauri::command]
pub fn list_chat_tags_command(pool: State<'_, DbPool>) -> Result<Vec<ChatTag>, String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .list_tags()
        .map_err(|e| format!("Failed to list tags: {}", e))
}

/// Delete a tag
#[tauri::command]
pub fn delete_chat_tag_command(tag_id: String, pool: State<'_, DbPool>) -> Result<(), String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .delete_tag(&tag_id)
        .map_err(|e| format!("Failed to delete tag: {}", e))
}

/// Add a tag to a session
#[tauri::command]
pub fn add_tag_to_session_command(
    session_id: String,
    tag_id: String,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .add_tag_to_session(&session_id, &tag_id)
        .map_err(|e| format!("Failed to add tag: {}", e))
}

/// Remove a tag from a session
#[tauri::command]
pub fn remove_tag_from_session_command(
    session_id: String,
    tag_id: String,
    pool: State<'_, DbPool>,
) -> Result<(), String> {
    let chat_store = ChatStore::new(pool.inner().clone());

    chat_store
        .remove_tag_from_session(&session_id, &tag_id)
        .map_err(|e| format!("Failed to remove tag: {}", e))
}

// ===== Chat with Streaming =====

/// Database chat command with streaming response
/// API key is now provided as a parameter (stored in OS keychain on frontend)
#[tauri::command]
pub async fn database_chat_command(
    app_handle: AppHandle,
    workspace_id: String,
    session_id: String,
    message: String,
    provider_id: String,
    model: String,
    api_key: String,
    pool: State<'_, DbPool>,
    connection_manager: State<'_, Arc<ConnectionManager>>,
) -> Result<(), String> {
    let chat_store = ChatStore::new(pool.inner().clone());
    let workspace_manager = WorkspaceManager::new(pool.inner().clone());

    // Save user message
    chat_store
        .add_message(&session_id, "user", &message)
        .map_err(|e| format!("Failed to save user message: {}", e))?;

    // Get workspace
    let workspace = workspace_manager
        .get_workspace(&workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    // Get or create provider using connection manager
    let provider = connection_manager
        .get_provider(&workspace_id, workspace.connection_config.clone())
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Create introspection service
    let introspection_service = IntrospectionService::new(provider.clone());

    // Analyze schema to get enriched metadata
    let schema_snapshot = introspection_service
        .analyze_schema()
        .await
        .map_err(|e| format!("Failed to analyze schema: {}", e))?;

    // Create LLM provider dynamically from database config
    let llm_provider = create_provider_from_db(&pool, &provider_id, &api_key)
        .await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    // Get AI settings from database
    let settings = {
        let mut conn = pool.get().map_err(|e| format!("Failed to get DB connection: {}", e))?;
        get_settings(&mut conn).map_err(|e| format!("Failed to load settings: {}", e))?
    };

    // Get existing messages for context
    let session = chat_store
        .get_session_with_details(&session_id)
        .map_err(|e| format!("Failed to get session: {}", e))?;

    // Convert history to internal format (exclude the message we just added)
    let chat_history: Vec<ChatHistoryMessage> = session
        .messages
        .iter()
        .filter(|m| m.content != message || m.role != "user")
        .map(|m| ChatHistoryMessage {
            role: m.role.clone(),
            content: m.content.clone(),
        })
        .collect();

    // Create the chat prompt with schema context
    let chat_prompt = DatabaseChatPrompt::new(
        schema_snapshot.tables.clone(),
        schema_snapshot.relationships.clone(),
        chat_history,
        message.clone(),
    );

    // Render prompt messages
    let messages = chat_prompt.render();

    // Create completion request with streaming using settings from database
    let request = CompletionRequest::new(&model, messages)
        .with_temperature(settings.temperature)
        .with_max_tokens(settings.max_tokens as u32)
        .with_stream(settings.stream_responses);

    // Stream the response
    let mut stream = llm_provider
        .stream(request)
        .await
        .map_err(|e| format!("Failed to start streaming: {}", e))?;

    // Collect the full response
    let mut full_response = String::new();

    // Process stream chunks and emit events to frontend
    while let Some(chunk_result) = stream.next().await {
        match chunk_result {
            Ok(chunk) => {
                full_response.push_str(&chunk.delta);

                let event_payload = ChatStreamChunk {
                    content: chunk.delta,
                    is_final: chunk.is_final,
                };

                // Emit event to frontend
                app_handle
                    .emit("chat-stream-chunk", event_payload)
                    .map_err(|e| format!("Failed to emit event: {}", e))?;
            }
            Err(e) => {
                // Emit error as final chunk
                let error_payload = ChatStreamChunk {
                    content: format!("\n\n*Error: {}*", e),
                    is_final: true,
                };
                app_handle
                    .emit("chat-stream-chunk", error_payload)
                    .map_err(|e| format!("Failed to emit error event: {}", e))?;
                break;
            }
        }
    }

    // Save assistant message
    chat_store
        .add_message(&session_id, "assistant", &full_response)
        .map_err(|e| format!("Failed to save assistant message: {}", e))?;

    // Generate title if this is the first exchange (2 messages: user + assistant)
    let updated_session = chat_store
        .get_session_with_details(&session_id)
        .map_err(|e| format!("Failed to get updated session: {}", e))?;

    if updated_session.messages.len() == 2 && updated_session.title == "New Chat" {
        // Generate title in background - don't block
        let pool_clone = pool.inner().clone();
        let session_id_clone = session_id.clone();
        let message_clone = message.clone();
        let provider_id_clone = provider_id.clone();
        let api_key_clone = api_key.clone();
        let app_handle_clone = app_handle.clone();

        tokio::spawn(async move {
            if let Ok(title) = generate_chat_title(&pool_clone, &provider_id_clone, &api_key_clone, &message_clone).await {
                let chat_store = ChatStore::new(pool_clone);
                if chat_store.update_session_title(&session_id_clone, &title).is_ok() {
                    // Emit event to frontend to update the title in UI
                    let _ = app_handle_clone.emit("chat-title-updated", (
                        session_id_clone,
                        title
                    ));
                }
            }
        });
    }

    Ok(())
}

/// Generate a short title for a chat based on the first message
async fn generate_chat_title(
    pool: &DbPool,
    provider_id: &str,
    api_key: &str,
    first_message: &str,
) -> Result<String, String> {
    let llm_provider = create_provider_from_db(pool, provider_id, api_key)
        .await
        .map_err(|e| format!("Failed to create LLM provider: {}", e))?;

    let messages = vec![
        Message::system("Generate a very short (3-5 words) title for a database chat conversation. The title should capture the main topic. Return ONLY the title, no quotes or punctuation."),
        Message::user(format!("First message: {}", first_message)),
    ];

    let request = CompletionRequest::new("google/gemini-3-flash", messages)
        .with_temperature(0.3)
        .with_max_tokens(20);

    let response = llm_provider
        .complete(request)
        .await
        .map_err(|e| format!("Failed to generate title: {}", e))?;

    let title = response.content.trim().to_string();

    // Ensure title is reasonable
    if title.is_empty() || title.len() > 50 {
        return Ok("Database Chat".to_string());
    }

    Ok(title)
}
