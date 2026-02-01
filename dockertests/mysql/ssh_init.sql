-- MySQL SSH Test Database Schema
-- Comprehensive schema matching the main init.sql for consistency

-- ============================================================================
-- TRANSACTIONAL TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    INDEX idx_users_email (email),
    INDEX idx_users_deleted_at (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS posts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    INDEX idx_posts_user_id (user_id),
    INDEX idx_posts_status (status),
    INDEX idx_posts_deleted_at (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS comments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    post_id INT NOT NULL,
    user_id INT NOT NULL,
    content TEXT NOT NULL,
    is_approved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_comments_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_comments_post_id (post_id),
    INDEX idx_comments_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- JUNCTION TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_roles (
    user_id INT NOT NULL,
    role_id INT NOT NULL,
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tags (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    slug VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS post_tags (
    post_id INT NOT NULL,
    tag_id INT NOT NULL,
    PRIMARY KEY (post_id, tag_id),
    CONSTRAINT fk_post_tags_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_post_tags_tag FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- CONFIGURATION TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS settings (
    `key` VARCHAR(100) PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feature_flags (
    name VARCHAR(100) PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- AUDIT TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INT NOT NULL,
    action ENUM('CREATE', 'UPDATE', 'DELETE') NOT NULL,
    old_values JSON,
    new_values JSON,
    created_by INT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_logs_entity (entity_type, entity_id),
    INDEX idx_audit_logs_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    activity_type VARCHAR(50) NOT NULL,
    metadata JSON,
    ip_address VARCHAR(45),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_activity_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- VIEWS
-- ============================================================================

-- Active users view: Filters out soft-deleted users
CREATE VIEW active_users AS
SELECT id, username, email, is_active, created_at, updated_at
FROM users
WHERE deleted_at IS NULL AND is_active = TRUE;

-- Published posts view: Only published, non-deleted posts
CREATE VIEW published_posts AS
SELECT id, user_id, title, content, created_at, updated_at
FROM posts
WHERE status = 'published' AND deleted_at IS NULL;

-- Post summary view: Posts with author, comment count, and tag count
CREATE VIEW post_summary AS
SELECT
    p.id,
    p.title,
    p.status,
    u.username AS author,
    p.created_at,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.is_approved = TRUE) AS comment_count,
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
    r.description AS role_description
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
    ual.metadata,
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
    GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ', ') AS tags
FROM posts p
LEFT JOIN post_tags pt ON p.id = pt.post_id
LEFT JOIN tags t ON pt.tag_id = t.id
WHERE p.deleted_at IS NULL
GROUP BY p.id, p.title, p.status;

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
INSERT INTO settings (`key`, value, description) VALUES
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
