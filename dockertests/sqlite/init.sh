#!/bin/sh
# Initialize SQLite test database with comprehensive schema

set -e

echo "Installing SQLite..."
apk add --no-cache sqlite

DB_FILE="/data/testdb.db"

echo "Creating test database at $DB_FILE..."

# Remove existing database if present
rm -f "$DB_FILE"

# Create database with comprehensive test schema
sqlite3 "$DB_FILE" << 'EOF'
-- ============================================================================
-- TRANSACTIONAL TABLES
-- ============================================================================

-- Users table: Transactional with timestamps and soft delete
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

-- Posts table: Transactional with implicit FK, status enum, soft delete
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

-- Comments table: Transactional with explicit FK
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

-- Roles table (for many-to-many)
CREATE TABLE roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT
);

-- User-Role junction table: Should be detected as Junction role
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

-- Settings table: Should be detected as Configuration role
CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT
);

-- Feature flags table: Configuration role
CREATE TABLE feature_flags (
    name TEXT PRIMARY KEY,
    enabled BOOLEAN DEFAULT 0,
    description TEXT
);

-- ============================================================================
-- AUDIT TABLES
-- ============================================================================

-- Audit logs table: Should be detected as Audit role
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

-- User activity log: Audit role with user tracking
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
-- VIEWS
-- ============================================================================

-- Active users view: Filters out soft-deleted users
CREATE VIEW active_users AS
SELECT id, username, email, is_active, created_at, updated_at
FROM users
WHERE deleted_at IS NULL AND is_active = 1;

-- Published posts view: Only published, non-deleted posts
CREATE VIEW published_posts AS
SELECT id, user_id, title, content, view_count, created_at, updated_at
FROM posts
WHERE status = 'published' AND deleted_at IS NULL;

-- Post summary view: Posts with author, comment count, and tag count
CREATE VIEW post_summary AS
SELECT
    p.id,
    p.title,
    p.status,
    p.view_count,
    u.username AS author,
    p.created_at,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.is_approved = 1) AS comment_count,
    (SELECT COUNT(*) FROM post_tags pt WHERE pt.post_id = p.id) AS tag_count
FROM posts p
JOIN users u ON p.user_id = u.id
WHERE p.deleted_at IS NULL;

-- User roles view: Users with their assigned roles
CREATE VIEW user_with_roles AS
SELECT
    u.id AS user_id,
    u.username,
    u.email,
    r.name AS role_name,
    r.description AS role_description,
    ur.assigned_at
FROM users u
LEFT JOIN user_roles ur ON u.id = ur.user_id
LEFT JOIN roles r ON ur.role_id = r.id
WHERE u.deleted_at IS NULL;

-- Recent activity view: User activity with user details
CREATE VIEW recent_activity AS
SELECT
    ual.id,
    u.username,
    ual.activity_type,
    ual.ip_address,
    ual.created_at
FROM user_activity_log ual
JOIN users u ON ual.user_id = u.id
ORDER BY ual.created_at DESC;

-- Post with tags view: Posts and their associated tags as comma-separated list
CREATE VIEW post_with_tags AS
SELECT
    p.id,
    p.title,
    p.status,
    GROUP_CONCAT(t.name, ', ') AS tags
FROM posts p
LEFT JOIN post_tags pt ON p.id = pt.post_id
LEFT JOIN tags t ON pt.tag_id = t.id
WHERE p.deleted_at IS NULL
GROUP BY p.id, p.title, p.status;

-- ============================================================================
-- SAMPLE DATA
-- ============================================================================

-- Insert roles
INSERT INTO roles (name, description) VALUES 
    ('admin', 'Administrator with full access'),
    ('editor', 'Can create and edit content'),
    ('viewer', 'Read-only access');

-- Insert users
INSERT INTO users (username, email, password_hash, is_active) VALUES 
    ('alice', 'alice@example.com', 'hash1', 1),
    ('bob', 'bob@example.com', 'hash2', 1),
    ('charlie', 'charlie@example.com', 'hash3', 0),
    ('deleted_user', 'deleted@example.com', 'hash4', 0);

-- Soft delete one user
UPDATE users SET deleted_at = CURRENT_TIMESTAMP WHERE username = 'deleted_user';

-- Assign roles
INSERT INTO user_roles (user_id, role_id) VALUES 
    (1, 1), -- alice is admin
    (2, 2), -- bob is editor
    (3, 3); -- charlie is viewer

-- Insert tags
INSERT INTO tags (name, slug) VALUES 
    ('Technology', 'technology'),
    ('Tutorial', 'tutorial'),
    ('News', 'news');

-- Insert posts
INSERT INTO posts (user_id, title, content, status, view_count) VALUES 
    (1, 'Welcome to the Blog', 'This is the first post!', 'published', 150),
    (1, 'Getting Started with SQLite', 'SQLite is a great database...', 'published', 89),
    (2, 'Draft Post', 'This is still being written...', 'draft', 0),
    (1, 'Archived Post', 'Old content', 'archived', 45);

-- Soft delete one post
UPDATE posts SET deleted_at = CURRENT_TIMESTAMP WHERE title = 'Archived Post';

-- Tag posts
INSERT INTO post_tags (post_id, tag_id) VALUES 
    (1, 3), -- Welcome -> News
    (2, 1), -- Getting Started -> Technology
    (2, 2); -- Getting Started -> Tutorial

-- Insert comments
INSERT INTO comments (post_id, user_id, content, is_approved) VALUES 
    (1, 2, 'Great post!', 1),
    (1, 3, 'Thanks for sharing', 1),
    (2, 2, 'Very helpful tutorial', 1),
    (2, 3, 'Spam comment', 0);

-- Insert settings
INSERT INTO settings (key, value, description) VALUES 
    ('site_name', 'My Awesome Blog', 'The name of the website'),
    ('posts_per_page', '10', 'Number of posts to show per page'),
    ('allow_comments', 'true', 'Whether comments are enabled'),
    ('maintenance_mode', 'false', 'Site maintenance mode');

-- Insert feature flags
INSERT INTO feature_flags (name, enabled, description) VALUES 
    ('dark_mode', 1, 'Enable dark mode theme'),
    ('beta_features', 0, 'Enable beta features'),
    ('analytics', 1, 'Enable analytics tracking');

-- Insert audit logs
INSERT INTO audit_logs (table_name, record_id, action, created_by) VALUES 
    ('users', 1, 'create', NULL),
    ('users', 1, 'update', 1),
    ('posts', 1, 'create', 1),
    ('posts', 1, 'update', 1);

-- Insert user activity
INSERT INTO user_activity_log (user_id, activity_type, ip_address) VALUES 
    (1, 'login', '192.168.1.1'),
    (1, 'create_post', '192.168.1.1'),
    (2, 'login', '192.168.1.2'),
    (2, 'comment', '192.168.1.2');

EOF

echo "Test database created successfully!"
echo ""
echo "Database statistics:"
sqlite3 "$DB_FILE" << 'EOF'
.mode column
.headers on
SELECT 
    name as table_name,
    (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%') as total_tables
FROM sqlite_master 
WHERE type='table' AND name NOT LIKE 'sqlite_%'
LIMIT 1;

SELECT 'Total rows across all tables:' as metric, 
    (SELECT COUNT(*) FROM users) +
    (SELECT COUNT(*) FROM posts) +
    (SELECT COUNT(*) FROM comments) +
    (SELECT COUNT(*) FROM roles) +
    (SELECT COUNT(*) FROM user_roles) +
    (SELECT COUNT(*) FROM tags) +
    (SELECT COUNT(*) FROM post_tags) +
    (SELECT COUNT(*) FROM settings) +
    (SELECT COUNT(*) FROM feature_flags) +
    (SELECT COUNT(*) FROM audit_logs) +
    (SELECT COUNT(*) FROM user_activity_log) as value;
EOF

echo ""
echo "Database ready at: $DB_FILE"
echo "You can now use this database for testing."
echo ""
echo "To keep container running, sleeping..."
tail -f /dev/null
