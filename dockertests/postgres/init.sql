-- PostgreSQL Test Database Schema
-- This schema mirrors the SQLite test database for consistency

-- ============================================================================
-- TRANSACTIONAL TABLES (with timestamps, soft deletes, and status columns)
-- ============================================================================

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL
);

COMMENT ON TABLE users IS 'User accounts with authentication and soft delete support';
COMMENT ON COLUMN users.email IS 'Unique email address for login';
COMMENT ON COLUMN users.deleted_at IS 'Soft delete timestamp';

CREATE TABLE posts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    CONSTRAINT posts_status_check CHECK (status IN ('draft', 'published', 'archived'))
);

COMMENT ON TABLE posts IS 'Blog posts with status workflow';
COMMENT ON COLUMN posts.user_id IS 'Foreign key to users table (implicit in test)';
COMMENT ON COLUMN posts.status IS 'Post status: draft, published, or archived';

CREATE TABLE comments (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    is_approved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_comments_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

COMMENT ON TABLE comments IS 'Comments on posts with approval workflow';

-- ============================================================================
-- JUNCTION TABLES (exactly 2 foreign keys, minimal columns)
-- ============================================================================

CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT
);

COMMENT ON TABLE roles IS 'User roles for access control';

CREATE TABLE user_roles (
    user_id INTEGER NOT NULL,
    role_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
);

COMMENT ON TABLE user_roles IS 'Junction table linking users to roles';

CREATE TABLE tags (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    slug VARCHAR(50) NOT NULL UNIQUE
);

COMMENT ON TABLE tags IS 'Content tags for categorization';

CREATE TABLE post_tags (
    post_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (post_id, tag_id),
    CONSTRAINT fk_post_tags_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_post_tags_tag FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

COMMENT ON TABLE post_tags IS 'Junction table linking posts to tags';

-- ============================================================================
-- CONFIGURATION TABLES (key-value patterns, low row count, no timestamps)
-- ============================================================================

CREATE TABLE settings (
    key VARCHAR(100) PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT
);

COMMENT ON TABLE settings IS 'Application configuration settings';

CREATE TABLE feature_flags (
    name VARCHAR(100) PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT
);

COMMENT ON TABLE feature_flags IS 'Feature toggle flags';

-- ============================================================================
-- AUDIT TABLES (comprehensive timestamps and user tracking)
-- ============================================================================

CREATE TABLE audit_logs (
    id SERIAL PRIMARY KEY,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INTEGER NOT NULL,
    action VARCHAR(20) NOT NULL,
    old_values JSONB,
    new_values JSONB,
    created_by INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT audit_logs_action_check CHECK (action IN ('CREATE', 'UPDATE', 'DELETE'))
);

COMMENT ON TABLE audit_logs IS 'Audit trail for data changes';
COMMENT ON COLUMN audit_logs.created_by IS 'User ID who performed the action';

CREATE TABLE user_activity_log (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    activity_type VARCHAR(50) NOT NULL,
    metadata JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

COMMENT ON TABLE user_activity_log IS 'User activity tracking';

-- ============================================================================
-- INDEXES for performance
-- ============================================================================

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_deleted_at ON users(deleted_at);
CREATE INDEX idx_posts_user_id ON posts(user_id);
CREATE INDEX idx_posts_status ON posts(status);
CREATE INDEX idx_posts_deleted_at ON posts(deleted_at);
CREATE INDEX idx_comments_post_id ON comments(post_id);
CREATE INDEX idx_comments_user_id ON comments(user_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);
CREATE INDEX idx_activity_user_id ON user_activity_log(user_id);

-- ============================================================================
-- SAMPLE DATA
-- ============================================================================

-- Users
INSERT INTO users (email, username, password_hash, is_active, created_at, updated_at, deleted_at) VALUES
('alice@example.com', 'alice', '$2a$10$abcdef...', TRUE, '2024-01-01 10:00:00', '2024-01-01 10:00:00', NULL),
('bob@example.com', 'bob', '$2a$10$ghijkl...', TRUE, '2024-01-02 11:00:00', '2024-01-02 11:00:00', NULL),
('charlie@example.com', 'charlie', '$2a$10$mnopqr...', FALSE, '2024-01-03 12:00:00', '2024-01-03 12:00:00', NULL),
('deleted@example.com', 'deleted_user', '$2a$10$stuvwx...', FALSE, '2024-01-04 13:00:00', '2024-01-10 15:00:00', '2024-01-10 15:00:00');

-- Roles
INSERT INTO roles (name, description) VALUES
('admin', 'Administrator with full access'),
('editor', 'Can edit content'),
('viewer', 'Read-only access');

-- User Roles
INSERT INTO user_roles (user_id, role_id) VALUES
(1, 1), -- alice is admin
(2, 2), -- bob is editor
(3, 3); -- charlie is viewer

-- Posts
INSERT INTO posts (user_id, title, content, status, created_at, updated_at, deleted_at) VALUES
(1, 'First Post', 'This is the first post content.', 'published', '2024-01-05 10:00:00', '2024-01-05 10:00:00', NULL),
(1, 'Draft Post', 'This is a draft.', 'draft', '2024-01-06 11:00:00', '2024-01-06 11:00:00', NULL),
(2, 'Bobs Post', 'Content from Bob.', 'published', '2024-01-07 12:00:00', '2024-01-07 12:00:00', NULL),
(2, 'Deleted Post', 'This was deleted.', 'archived', '2024-01-08 13:00:00', '2024-01-12 14:00:00', '2024-01-12 14:00:00');

-- Tags
INSERT INTO tags (name, slug) VALUES
('Technology', 'technology'),
('Tutorial', 'tutorial'),
('News', 'news');

-- Post Tags
INSERT INTO post_tags (post_id, tag_id) VALUES
(1, 1), -- First Post -> Technology
(1, 2), -- First Post -> Tutorial
(3, 1), -- Bobs Post -> Technology
(3, 3); -- Bobs Post -> News

-- Comments
INSERT INTO comments (post_id, user_id, content, is_approved, created_at, updated_at) VALUES
(1, 2, 'Great post!', TRUE, '2024-01-05 11:00:00', '2024-01-05 11:00:00'),
(1, 3, 'Very helpful.', TRUE, '2024-01-05 12:00:00', '2024-01-05 12:00:00'),
(3, 1, 'Nice work Bob!', TRUE, '2024-01-07 13:00:00', '2024-01-07 13:00:00'),
(3, 3, 'Spam comment', FALSE, '2024-01-07 14:00:00', '2024-01-07 14:00:00');

-- Settings
INSERT INTO settings (key, value, description) VALUES
('site_name', 'My Blog', 'The name of the website'),
('max_upload_size', '10485760', 'Maximum file upload size in bytes'),
('timezone', 'UTC', 'Server timezone'),
('maintenance_mode', 'false', 'Enable maintenance mode');

-- Feature Flags
INSERT INTO feature_flags (name, enabled, description) VALUES
('dark_mode', TRUE, 'Enable dark mode UI'),
('comments_enabled', TRUE, 'Allow users to post comments'),
('beta_features', FALSE, 'Enable experimental features');

-- Audit Logs
INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, created_by, created_at) VALUES
('users', 1, 'CREATE', NULL, '{"email": "alice@example.com", "username": "alice"}', NULL, '2024-01-01 10:00:00'),
('posts', 1, 'CREATE', NULL, '{"title": "First Post", "status": "draft"}', 1, '2024-01-05 10:00:00'),
('posts', 1, 'UPDATE', '{"status": "draft"}', '{"status": "published"}', 1, '2024-01-05 10:05:00'),
('users', 4, 'DELETE', '{"email": "deleted@example.com"}', NULL, 1, '2024-01-10 15:00:00');

-- User Activity Log
INSERT INTO user_activity_log (user_id, activity_type, metadata, ip_address, created_at) VALUES
(1, 'login', '{"method": "password"}', '192.168.1.100', '2024-01-05 09:00:00'),
(1, 'create_post', '{"post_id": 1}', '192.168.1.100', '2024-01-05 10:00:00'),
(2, 'login', '{"method": "password"}', '192.168.1.101', '2024-01-07 11:00:00'),
(2, 'create_post', '{"post_id": 3}', '192.168.1.101', '2024-01-07 12:00:00'),
(1, 'delete_user', '{"user_id": 4}', '192.168.1.100', '2024-01-10 15:00:00');

-- Update sequence values to ensure future inserts work correctly
SELECT setval('users_id_seq', (SELECT MAX(id) FROM users));
SELECT setval('posts_id_seq', (SELECT MAX(id) FROM posts));
SELECT setval('comments_id_seq', (SELECT MAX(id) FROM comments));
SELECT setval('roles_id_seq', (SELECT MAX(id) FROM roles));
SELECT setval('tags_id_seq', (SELECT MAX(id) FROM tags));
SELECT setval('audit_logs_id_seq', (SELECT MAX(id) FROM audit_logs));
SELECT setval('user_activity_log_id_seq', (SELECT MAX(id) FROM user_activity_log));
