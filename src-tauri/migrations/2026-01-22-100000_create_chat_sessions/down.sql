-- Drop indexes
DROP INDEX IF EXISTS idx_chat_session_tags_tag;
DROP INDEX IF EXISTS idx_chat_session_tags_session;
DROP INDEX IF EXISTS idx_chat_messages_session;
DROP INDEX IF EXISTS idx_chat_sessions_updated;
DROP INDEX IF EXISTS idx_chat_sessions_bookmarked;
DROP INDEX IF EXISTS idx_chat_sessions_workspace;

-- Drop tables
DROP TABLE IF EXISTS chat_session_tags;
DROP TABLE IF EXISTS chat_tags;
DROP TABLE IF EXISTS chat_messages;
DROP TABLE IF EXISTS chat_sessions;
