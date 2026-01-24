-- MySQL Test Database Schema
-- Creates both test_introspection (with 1000 rows) and testdb (with sample data)
-- This schema mirrors the PostgreSQL test database for consistency

-- Create testdb database for compatibility with SSH testing
CREATE DATABASE IF NOT EXISTS testdb;
GRANT ALL PRIVILEGES ON testdb.* TO 'testuser'@'%';
FLUSH PRIVILEGES;

-- ============================================================================
-- Create tables in test_introspection (current database, with 1000 rows)
-- ============================================================================

-- TRANSACTIONAL TABLES
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE posts (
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

CREATE TABLE comments (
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

-- JUNCTION TABLES
CREATE TABLE roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_roles (
    user_id INT NOT NULL,
    role_id INT NOT NULL,
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tags (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    slug VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE post_tags (
    post_id INT NOT NULL,
    tag_id INT NOT NULL,
    PRIMARY KEY (post_id, tag_id),
    CONSTRAINT fk_post_tags_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_post_tags_tag FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- CONFIGURATION TABLES
CREATE TABLE settings (
    `key` VARCHAR(100) PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE feature_flags (
    name VARCHAR(100) PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- AUDIT TABLES
CREATE TABLE audit_logs (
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

CREATE TABLE user_activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    activity_type VARCHAR(50) NOT NULL,
    metadata JSON,
    ip_address VARCHAR(45),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_activity_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- INDEXES for performance
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_deleted_at ON users(deleted_at);

-- SAMPLE DATA (1000 rows) for test_introspection
INSERT INTO users (email, username, password_hash, is_active, created_at, updated_at, deleted_at) VALUES
('user1@example.com', 'user1', '$2a$10$abcdef...', TRUE, '2024-01-01 10:00:00', '2024-01-01 10:00:00', NULL),
('user2@example.com', 'user2', '$2a$10$ghijkl...', TRUE, '2024-01-02 11:00:00', '2024-01-02 11:00:00', NULL),
('user3@example.com', 'user3', '$2a$10$mnopqr...', FALSE, '2024-01-03 12:00:00', '2024-01-03 12:00:00', NULL),
('alice@example.com', 'alice', '$2a$10$abcdef...', TRUE, '2024-01-04 13:00:00', '2024-01-04 13:00:00', NULL),
('bob@example.com', 'bob', '$2a$10$ghijkl...', TRUE, '2024-01-05 14:00:00', '2024-01-05 14:00:00', NULL),
('charlie@example.com', 'charlie', '$2a$10$mnopqr...', FALSE, '2024-01-06 15:00:00', '2024-01-06 15:00:00', NULL),
('deleted@example.com', 'deleted_user', '$2a$10$stuvwx...', FALSE, '2024-01-07 16:00:00', '2024-01-10 17:00:00', '2024-01-10 17:00:00');

DELIMITER //
CREATE PROCEDURE generate_users()
BEGIN
    DECLARE i INT DEFAULT 8;
    WHILE i <= 100 DO
        INSERT INTO users (email, username, password_hash, is_active, created_at, updated_at) VALUES
        (CONCAT('user', i, '@example.com'), CONCAT('user', i), '$2a$10$hash...', IF(i % 10 = 0, FALSE, TRUE), DATE_ADD('2024-01-01', INTERVAL i HOUR), DATE_ADD('2024-01-01', INTERVAL i HOUR));
        SET i = i + 1;
    END WHILE;
END //
DELIMITER ;

CALL generate_users();
DROP PROCEDURE generate_users;

INSERT INTO roles (name, description) VALUES
('admin', 'Administrator with full access'),
('editor', 'Can edit content'),
('viewer', 'Read-only access');

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
CROSS JOIN roles r
WHERE u.id <= 50 AND ((u.id + r.id) % 3 = 0);

INSERT INTO tags (name, slug) VALUES
('Technology', 'technology'),
('Tutorial', 'tutorial'),
('News', 'news'),
('Programming', 'programming'),
('Database', 'database'),
('Web Development', 'web-development'),
('DevOps', 'devops'),
('Security', 'security'),
('AI/ML', 'ai-ml'),
('Cloud', 'cloud');

INSERT INTO posts (user_id, title, content, status, created_at, updated_at, deleted_at) VALUES
(1, 'First Post', 'This is the first post content.', 'published', '2024-01-05 10:00:00', '2024-01-05 10:00:00', NULL),
(1, 'Draft Post', 'This is a draft.', 'draft', '2024-01-06 11:00:00', '2024-01-06 11:00:00', NULL),
(2, 'Bobs Post', 'Content from Bob.', 'published', '2024-01-07 12:00:00', '2024-01-07 12:00:00', NULL),
(2, 'Deleted Post', 'This was deleted.', 'archived', '2024-01-08 13:00:00', '2024-01-12 14:00:00', '2024-01-12 14:00:00'),
(3, 'Tutorial: Getting Started', 'Learn the basics step by step.', 'published', '2024-01-09 15:00:00', '2024-01-09 15:00:00', NULL),
(4, 'Advanced Techniques', 'Deep dive into advanced topics.', 'published', '2024-01-10 16:00:00', '2024-01-10 16:00:00', NULL),
(5, 'Quick Tips', 'Quick tips and tricks.', 'published', '2024-01-11 17:00:00', '2024-01-11 17:00:00', NULL);

DELIMITER //
CREATE PROCEDURE generate_posts()
BEGIN
    DECLARE i INT DEFAULT 8;
    DECLARE user_id INT;
    DECLARE status_val VARCHAR(20);
    WHILE i <= 600 DO
        SET user_id = (i % 100) + 1;
        SET status_val = CASE
            WHEN i % 3 = 0 THEN 'published'
            WHEN i % 3 = 1 THEN 'draft'
            ELSE 'archived'
        END;
        INSERT INTO posts (user_id, title, content, status, created_at, updated_at) VALUES
        (user_id, CONCAT('Post ', i), CONCAT('Content for post ', i, '. This is a sample post with some content.'), status_val, DATE_ADD('2024-01-01', INTERVAL i MINUTE), DATE_ADD('2024-01-01', INTERVAL i MINUTE));
        SET i = i + 1;
    END WHILE;
END //
DELIMITER ;

CALL generate_posts();
DROP PROCEDURE generate_posts;

INSERT INTO post_tags (post_id, tag_id)
SELECT p.id, t.id
FROM posts p
CROSS JOIN tags t
WHERE p.id <= 200 AND ((p.id + t.id) % 5 = 0);

INSERT INTO comments (post_id, user_id, content, is_approved, created_at, updated_at) VALUES
(1, 2, 'Great post!', TRUE, '2024-01-05 11:00:00', '2024-01-05 11:00:00'),
(1, 3, 'Very helpful.', TRUE, '2024-01-05 12:00:00', '2024-01-05 12:00:00'),
(3, 1, 'Nice work Bob!', TRUE, '2024-01-07 13:00:00', '2024-01-07 13:00:00'),
(3, 3, 'Spam comment', FALSE, '2024-01-07 14:00:00', '2024-01-07 14:00:00'),
(5, 2, 'Thanks for the tutorial!', TRUE, '2024-01-09 16:00:00', '2024-01-09 16:00:00');

DELIMITER //
CREATE PROCEDURE generate_comments()
BEGIN
    DECLARE i INT DEFAULT 6;
    DECLARE post_id INT;
    DECLARE user_id INT;
    WHILE i <= 300 DO
        SET post_id = (i % 600) + 1;
        SET user_id = (i % 100) + 1;
        INSERT INTO comments (post_id, user_id, content, is_approved, created_at, updated_at) VALUES
        (post_id, user_id, CONCAT('Comment ', i), IF(i % 4 = 0, FALSE, TRUE), DATE_ADD('2024-01-01', INTERVAL i SECOND), DATE_ADD('2024-01-01', INTERVAL i SECOND));
        SET i = i + 1;
    END WHILE;
END //
DELIMITER ;

CALL generate_comments();
DROP PROCEDURE generate_comments;

INSERT INTO settings (`key`, value, description) VALUES
('site_name', 'My Blog', 'The name of the website'),
('max_upload_size', '10485760', 'Maximum file upload size in bytes'),
('timezone', 'UTC', 'Server timezone'),
('maintenance_mode', 'false', 'Enable maintenance mode');

INSERT INTO feature_flags (name, enabled, description) VALUES
('dark_mode', TRUE, 'Enable dark mode UI'),
('comments_enabled', TRUE, 'Allow users to post comments'),
('beta_features', FALSE, 'Enable experimental features');

INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, created_by, created_at) VALUES
('users', 1, 'CREATE', NULL, '{"email": "user1@example.com", "username": "user1"}', NULL, '2024-01-01 10:00:00'),
('posts', 1, 'CREATE', NULL, '{"title": "First Post", "status": "draft"}', 1, '2024-01-05 10:00:00'),
('posts', 1, 'UPDATE', '{"status": "draft"}', '{"status": "published"}', 1, '2024-01-05 10:05:00'),
('users', 7, 'DELETE', '{"email": "deleted@example.com"}', NULL, 1, '2024-01-10 17:00:00');

INSERT INTO user_activity_log (user_id, activity_type, metadata, ip_address, created_at) VALUES
(1, 'login', '{"method": "password"}', '192.168.1.100', '2024-01-05 09:00:00'),
(1, 'create_post', '{"post_id": 1}', '192.168.1.100', '2024-01-05 10:00:00'),
(2, 'login', '{"method": "password"}', '192.168.1.101', '2024-01-07 11:00:00'),
(2, 'create_post', '{"post_id": 3}', '192.168.1.101', '2024-01-07 12:00:00'),
(1, 'delete_user', '{"user_id": 7}', '192.168.1.100', '2024-01-10 15:00:00');

-- ============================================================================
-- Create tables and sample data in testdb database
-- ============================================================================

USE testdb;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE posts (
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

CREATE TABLE comments (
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

CREATE TABLE roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_roles (
    user_id INT NOT NULL,
    role_id INT NOT NULL,
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tags (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    slug VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE post_tags (
    post_id INT NOT NULL,
    tag_id INT NOT NULL,
    PRIMARY KEY (post_id, tag_id),
    CONSTRAINT fk_post_tags_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_post_tags_tag FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE settings (
    `key` VARCHAR(100) PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE feature_flags (
    name VARCHAR(100) PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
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

CREATE TABLE user_activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    activity_type VARCHAR(50) NOT NULL,
    metadata JSON,
    ip_address VARCHAR(45),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_activity_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_deleted_at ON users(deleted_at);

-- Sample data for testdb (smaller dataset for SSH testing)
INSERT INTO users (email, username, password_hash, is_active, created_at, updated_at, deleted_at) VALUES
('user1@example.com', 'user1', '$2a$10$abcdef...', TRUE, '2024-01-01 10:00:00', '2024-01-01 10:00:00', NULL),
('user2@example.com', 'user2', '$2a$10$ghijkl...', TRUE, '2024-01-02 11:00:00', '2024-01-02 11:00:00', NULL),
('user3@example.com', 'user3', '$2a$10$mnopqr...', FALSE, '2024-01-03 12:00:00', '2024-01-03 12:00:00', NULL),
('alice@example.com', 'alice', '$2a$10$abcdef...', TRUE, '2024-01-04 13:00:00', '2024-01-04 13:00:00', NULL),
('bob@example.com', 'bob', '$2a$10$ghijkl...', TRUE, '2024-01-05 14:00:00', '2024-01-05 14:00:00', NULL),
('charlie@example.com', 'charlie', '$2a$10$mnopqr...', FALSE, '2024-01-06 15:00:00', '2024-01-06 15:00:00', NULL),
('deleted@example.com', 'deleted_user', '$2a$10$stuvwx...', FALSE, '2024-01-07 16:00:00', '2024-01-10 17:00:00', '2024-01-10 17:00:00');

INSERT INTO roles (name, description) VALUES
('admin', 'Administrator with full access'),
('editor', 'Can edit content'),
('viewer', 'Read-only access');

INSERT INTO user_roles (user_id, role_id) VALUES
(1, 1), (2, 2), (3, 3);

INSERT INTO tags (name, slug) VALUES
('Technology', 'technology'),
('Tutorial', 'tutorial'),
('News', 'news');

INSERT INTO posts (user_id, title, content, status, created_at, updated_at, deleted_at) VALUES
(1, 'First Post', 'This is the first post content.', 'published', '2024-01-05 10:00:00', '2024-01-05 10:00:00', NULL),
(1, 'Draft Post', 'This is a draft.', 'draft', '2024-01-06 11:00:00', '2024-01-06 11:00:00', NULL),
(2, 'Bobs Post', 'Content from Bob.', 'published', '2024-01-07 12:00:00', '2024-01-07 12:00:00', NULL),
(2, 'Deleted Post', 'This was deleted.', 'archived', '2024-01-08 13:00:00', '2024-01-12 14:00:00', '2024-01-12 14:00:00');

INSERT INTO post_tags (post_id, tag_id) VALUES
(1, 1), (1, 2), (3, 1), (3, 3);

INSERT INTO comments (post_id, user_id, content, is_approved, created_at, updated_at) VALUES
(1, 2, 'Great post!', TRUE, '2024-01-05 11:00:00', '2024-01-05 11:00:00'),
(1, 3, 'Very helpful.', TRUE, '2024-01-05 12:00:00', '2024-01-05 12:00:00'),
(3, 1, 'Nice work Bob!', TRUE, '2024-01-07 13:00:00', '2024-01-07 13:00:00'),
(3, 3, 'Spam comment', FALSE, '2024-01-07 14:00:00', '2024-01-07 14:00:00');

INSERT INTO settings (`key`, value, description) VALUES
('site_name', 'My Blog', 'The name of the website'),
('max_upload_size', '10485760', 'Maximum file upload size in bytes'),
('timezone', 'UTC', 'Server timezone'),
('maintenance_mode', 'false', 'Enable maintenance mode');

INSERT INTO feature_flags (name, enabled, description) VALUES
('dark_mode', TRUE, 'Enable dark mode UI'),
('comments_enabled', TRUE, 'Allow users to post comments'),
('beta_features', FALSE, 'Enable experimental features');

INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, created_by, created_at) VALUES
('users', 1, 'CREATE', NULL, '{"email": "user1@example.com", "username": "user1"}', NULL, '2024-01-01 10:00:00'),
('posts', 1, 'CREATE', NULL, '{"title": "First Post", "status": "draft"}', 1, '2024-01-05 10:00:00'),
('posts', 1, 'UPDATE', '{"status": "draft"}', '{"status": "published"}', 1, '2024-01-05 10:05:00'),
('users', 7, 'DELETE', '{"email": "deleted@example.com"}', NULL, 1, '2024-01-10 17:00:00');

INSERT INTO user_activity_log (user_id, activity_type, metadata, ip_address, created_at) VALUES
(1, 'login', '{"method": "password"}', '192.168.1.100', '2024-01-05 09:00:00'),
(1, 'create_post', '{"post_id": 1}', '192.168.1.100', '2024-01-05 10:00:00'),
(2, 'login', '{"method": "password"}', '192.168.1.101', '2024-01-07 11:00:00'),
(2, 'create_post', '{"post_id": 3}', '192.168.1.101', '2024-01-07 12:00:00'),
(1, 'delete_user', '{"user_id": 7}', '192.168.1.100', '2024-01-10 15:00:00');
