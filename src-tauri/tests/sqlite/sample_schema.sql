-- Sample SQLite database schema for integration testing.
--
-- This file provides a standalone SQL schema that can be used to create
-- test databases without requiring Docker. It represents a typical
-- blogging application with users, posts, comments, tags, and more.

-- ============================================================================
-- TRANSACTIONAL TABLES
-- ============================================================================

-- Users table: Core user accounts with timestamps and soft delete
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    is_active BOOLEAN DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL
);

-- Posts table: Blog posts with user reference
CREATE TABLE posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT,
    status TEXT CHECK(status IN ('draft', 'published', 'archived')) DEFAULT 'draft',
    view_count INTEGER DEFAULT 0,
    deleted_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comments table: Comments on posts
CREATE TABLE comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    is_approved BOOLEAN DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================================
-- JUNCTION TABLES
-- ============================================================================

-- Roles table (for many-to-many with users)
CREATE TABLE roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT
);

-- User-Role junction table
CREATE TABLE user_roles (
    user_id INTEGER NOT NULL,
    role_id INTEGER NOT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
);

-- Tags table (for many-to-many with posts)
CREATE TABLE tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE
);

-- Post-Tag junction table
CREATE TABLE post_tags (
    post_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (post_id, tag_id),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

-- ============================================================================
-- CONFIGURATION TABLES
-- ============================================================================

-- Settings table: Key-value configuration
CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT
);

-- Feature flags table
CREATE TABLE feature_flags (
    name TEXT PRIMARY KEY,
    enabled BOOLEAN DEFAULT 0,
    description TEXT
);

-- ============================================================================
-- AUDIT TABLES
-- ============================================================================

-- Audit logs table
CREATE TABLE audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    record_id INTEGER NOT NULL,
    action TEXT CHECK(action IN ('create', 'update', 'delete')) NOT NULL,
    old_values TEXT,
    new_values TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    FOREIGN KEY (created_by) REFERENCES users(id)
);

-- User activity log
CREATE TABLE user_activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    activity_type TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

CREATE INDEX idx_posts_user_id ON posts(user_id);
CREATE INDEX idx_posts_status ON posts(status);
CREATE INDEX idx_posts_created_at ON posts(created_at);
CREATE INDEX idx_comments_post_id ON comments(post_id);
CREATE INDEX idx_comments_user_id ON comments(user_id);
CREATE INDEX idx_audit_logs_table_record ON audit_logs(table_name, record_id);
CREATE INDEX idx_user_activity_user_id ON user_activity_log(user_id);

-- ============================================================================
-- SAMPLE DATA (Optional)
-- ============================================================================

-- Insert sample roles
INSERT INTO roles (name, description) VALUES
    ('admin', 'Administrator with full access'),
    ('editor', 'Can create and edit content'),
    ('viewer', 'Read-only access');

-- Insert sample users
INSERT INTO users (username, email, password_hash, is_active) VALUES
    ('alice', 'alice@example.com', 'hash1', 1),
    ('bob', 'bob@example.com', 'hash2', 1),
    ('charlie', 'charlie@example.com', 'hash3', 0);

-- Soft delete one user
UPDATE users SET deleted_at = CURRENT_TIMESTAMP WHERE username = 'charlie';

-- Assign roles
INSERT INTO user_roles (user_id, role_id) VALUES
    (1, 1), -- alice is admin
    (2, 2); -- bob is editor

-- Insert sample tags
INSERT INTO tags (name, slug) VALUES
    ('Technology', 'technology'),
    ('Tutorial', 'tutorial');

-- Insert sample posts
INSERT INTO posts (user_id, title, content, status) VALUES
    (1, 'Welcome', 'First post!', 'published'),
    (2, 'Draft Post', 'Still writing...', 'draft');

-- Insert sample comments
INSERT INTO comments (post_id, user_id, content, is_approved) VALUES
    (1, 2, 'Great post!', 1),
    (1, 1, 'Thanks!', 1);

-- Insert settings
INSERT INTO settings (key, value, description) VALUES
    ('site_name', 'My Blog', 'Website name'),
    ('posts_per_page', '10', 'Posts per page');

-- Insert feature flags
INSERT INTO feature_flags (name, enabled, description) VALUES
    ('dark_mode', 1, 'Dark mode theme'),
    ('beta_features', 0, 'Beta features');
