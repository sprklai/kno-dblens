//! Integration tests for SSH tunnel functionality
//!
//! These tests require the Docker test environment to be running:
//! ```bash
//! cd dockertests
//! docker-compose -f docker-compose-ssh.yml up -d
//! ```
//!
//! Run tests with:
//! ```bash
//! cargo test --test integration_ssh -- --ignored
//! ```

#[cfg(test)]
mod integration_tests {
    use local_ts_lib::database::config::{MySQLConfig, PostgreSQLConfig};
    use local_ts_lib::database::providers::ProviderFactory;
    use local_ts_lib::database::ssh::{SshAuth, SshConfig, SshTunnelService};
    use std::path::PathBuf;

    const SSH_HOST: &str = "localhost";
    const SSH_PORT: u16 = 2222;
    const SSH_USER: &str = "dblens";
    const SSH_PASSWORD: &str = "password";

    const POSTGRES_HOST: &str = "postgres";
    const POSTGRES_PORT: u16 = 5432;
    const POSTGRES_DB: &str = "testdb";
    const POSTGRES_USER: &str = "testuser";
    const POSTGRES_PASSWORD: &str = "testpass";

    const MYSQL_HOST: &str = "mysql";
    const MYSQL_PORT: u16 = 3306;
    const MYSQL_DB: &str = "testdb";
    const MYSQL_USER: &str = "testuser";
    const MYSQL_PASSWORD: &str = "testpass";

    /// Get the path to a test SSH private key
    fn get_test_key_path(key_name: &str) -> PathBuf {
        let mut path = std::env::current_dir().unwrap();
        // Navigate to dockertests/ssh-keys
        if path.ends_with("src-tauri") {
            path.pop();
        }
        path.push("dockertests");
        path.push("ssh-keys");
        path.push(key_name);
        path
    }

    fn create_ssh_config_password_auth() -> SshConfig {
        SshConfig {
            host: SSH_HOST.to_string(),
            port: SSH_PORT,
            username: SSH_USER.to_string(),
            auth: SshAuth::Password {
                password: SSH_PASSWORD.to_string(),
            },
            local_port: None,
        }
    }

    fn create_ssh_config_key_auth(key_name: &str, passphrase: Option<&str>) -> SshConfig {
        SshConfig {
            host: SSH_HOST.to_string(),
            port: SSH_PORT,
            username: SSH_USER.to_string(),
            auth: SshAuth::PrivateKey {
                key_path: get_test_key_path(key_name),
                passphrase: passphrase.map(|p| p.to_string()),
            },
            local_port: None,
        }
    }

    async fn create_postgres_config(ssh_config: Option<SshConfig>) -> ConnectionConfig {
        ConnectionConfig::PostgreSQL(PostgreSQLConfig {
            host: POSTGRES_HOST.to_string(),
            port: POSTGRES_PORT,
            database: POSTGRES_DB.to_string(),
            username: POSTGRES_USER.to_string(),
            password: Some(POSTGRES_PASSWORD.to_string()),
            use_ssl: false,
            ssh_tunnel: ssh_config,
        })
    }

    async fn create_mysql_config(ssh_config: Option<SshConfig>) -> ConnectionConfig {
        ConnectionConfig::MySQL(MySQLConfig {
            host: MYSQL_HOST.to_string(),
            port: MYSQL_PORT,
            database: MYSQL_DB.to_string(),
            username: MYSQL_USER.to_string(),
            password: Some(MYSQL_PASSWORD.to_string()),
            use_ssl: false,
            ssh_tunnel: ssh_config,
        })
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_ssh_connection_only() {
        let config = create_ssh_config_password_auth();
        let result = SshTunnelService::test_ssh_connection(&config).await;

        assert!(result.is_ok(), "SSH connection should succeed");
        println!("✓ SSH password authentication works");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_ssh_key_authentication() {
        let config = create_ssh_config_key_auth("id_rsa_test", None);
        let result = SshTunnelService::test_ssh_connection(&config).await;

        assert!(result.is_ok(), "SSH key authentication should succeed");
        println!("✓ SSH key authentication works (unencrypted key)");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_ssh_key_with_passphrase() {
        let config = create_ssh_config_key_auth("testpassphrase", Some("testpassphrase"));
        let result = SshTunnelService::test_ssh_connection(&config).await;

        assert!(result.is_ok(), "SSH key with passphrase should work");
        println!("✓ SSH key authentication works (encrypted key)");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_postgres_via_ssh_tunnel() {
        let ssh_config = Some(create_ssh_config_password_auth());
        let config = create_postgres_config(ssh_config.clone());

        let result = ProviderFactory::create(config).await;
        assert!(result.is_ok(), "Should connect to PostgreSQL via SSH");

        let provider = result.unwrap();
        let tables = provider.get_tables().await.unwrap();
        assert!(!tables.is_empty(), "Should have tables");
        
        // Check for expected tables
        let table_names: Vec<String> = tables.iter().map(|t| t.name.clone()).collect();
        assert!(table_names.contains(&"users".to_string()), "Should have users table");
        assert!(table_names.contains(&"posts".to_string()), "Should have posts table");
        assert!(table_names.contains(&"comments".to_string()), "Should have comments table");

        println!("✓ PostgreSQL connection via SSH tunnel works");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_mysql_via_ssh_tunnel() {
        let ssh_config = Some(create_ssh_config_password_auth());
        let config = create_mysql_config(ssh_config.clone());

        let result = ProviderFactory::create(config).await;
        assert!(result.is_ok(), "Should connect to MySQL via SSH");

        let provider = result.unwrap();
        let tables = provider.get_tables().await.unwrap();
        assert!(!tables.is_empty(), "Should have tables");

        // Check for expected tables
        let table_names: Vec<String> = tables.iter().map(|t| t.name.clone()).collect();
        assert!(table_names.contains(&"users".to_string()), "Should have users table");
        assert!(table_names.contains(&"posts".to_string()), "Should have posts table");
        assert!(table_names.contains(&"comments".to_string()), "Should have comments table");

        println!("✓ MySQL connection via SSH tunnel works");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_postgres_via_ssh_key_auth() {
        let ssh_config = Some(create_ssh_config_key_auth("id_rsa_test", None));
        let config = create_postgres_config(ssh_config.clone());

        let result = ProviderFactory::create(config).await;
        assert!(result.is_ok(), "Should connect via SSH key");

        let provider = result.unwrap();
        let tables = provider.get_tables().await.unwrap();
        assert!(!tables.is_empty(), "Should have tables");
        println!("✓ PostgreSQL via SSH with key auth works");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_mysql_via_ssh_key_auth() {
        let ssh_config = Some(create_ssh_config_key_auth("id_rsa_test", None));
        let config = create_mysql_config(ssh_config.clone());

        let result = ProviderFactory::create(config).await;
        assert!(result.is_ok(), "Should connect via SSH key");

        let provider = result.unwrap();
        let tables = provider.get_tables().await.unwrap();
        assert!(!tables.is_empty(), "Should have tables");
        println!("✓ MySQL via SSH with key auth works");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_tunnel_lifecycle() {
        let ssh_config = create_ssh_config_password_auth();

        // Establish tunnel
        let tunnel = SshTunnelService::establish_tunnel(
            &ssh_config,
            POSTGRES_HOST,
            POSTGRES_PORT,
        ).await.unwrap();

        let local_port = tunnel.local_port();
        assert!(local_port > 0, "Should have a valid local port");

        // Close tunnel
        tunnel.close().await.unwrap();
        println!("✓ Tunnel lifecycle works (establish → close)");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_invalid_ssh_credentials() {
        let bad_config = SshConfig {
            host: SSH_HOST.to_string(),
            port: SSH_PORT,
            username: "wronguser".to_string(),
            auth: SshAuth::Password {
                password: "wrongpass".to_string(),
            },
            local_port: None,
        };

        let result = SshTunnelService::test_ssh_connection(&bad_config).await;
        assert!(result.is_err(), "Should fail with bad credentials");
        println!("✓ Invalid credentials are properly rejected");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_postgres_columns_via_ssh() {
        let ssh_config = Some(create_ssh_config_password_auth());
        let config = create_postgres_config(ssh_config.clone());

        let result = ProviderFactory::create(config).await;
        assert!(result.is_ok(), "Should connect to PostgreSQL via SSH");

        let provider = result.unwrap();
        let columns = provider.get_columns("users").await.unwrap();
        assert!(!columns.is_empty(), "Should have columns");

        let column_names: Vec<String> = columns.iter().map(|c| c.name.clone()).collect();
        assert!(column_names.contains(&"id".to_string()), "Should have id column");
        assert!(column_names.contains(&"username".to_string()), "Should have username column");
        assert!(column_names.contains(&"email".to_string()), "Should have email column");

        println!("✓ Column introspection works through SSH tunnel");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_relationships_via_ssh() {
        let ssh_config = Some(create_ssh_config_password_auth());
        let config = create_postgres_config(ssh_config.clone());

        let result = ProviderFactory::create(config).await;
        assert!(result.is_ok(), "Should connect to PostgreSQL via SSH");

        let provider = result.unwrap();
        let relationships = provider.get_relationships().await.unwrap();
        assert!(!relationships.is_empty(), "Should have relationships");

        // Check for posts->users foreign key
        let post_user_rel: Vec<_> = relationships.iter()
            .filter(|r| r.from_table == "posts" && r.to_table == "users")
            .collect();
        assert!(!post_user_rel.is_empty(), "Should have posts->users relationship");

        println!("✓ Relationship detection works through SSH tunnel");
    }

    #[tokio::test]
    #[ignore] // Requires Docker environment
    async fn test_concurrent_ssh_tunnels() {
        let ssh_config1 = create_ssh_config_password_auth();
        let ssh_config2 = create_ssh_config_key_auth("id_rsa_test", None);

        // Establish two tunnels simultaneously
        let tunnel1 = SshTunnelService::establish_tunnel(
            &ssh_config1,
            POSTGRES_HOST,
            POSTGRES_PORT,
        );

        let tunnel2 = SshTunnelService::establish_tunnel(
            &ssh_config2,
            MYSQL_HOST,
            MYSQL_PORT,
        );

        let (result1, result2) = tokio::join!(tunnel1, tunnel2);

        assert!(result1.is_ok(), "First tunnel should establish");
        assert!(result2.is_ok(), "Second tunnel should establish");

        let (t1, t2) = (result1.unwrap(), result2.unwrap());

        // Verify they use different local ports
        assert_ne!(t1.local_port(), t2.local_port(), "Tunnels should use different ports");

        // Cleanup
        let _ = tokio::join!(t1.close(), t2.close());

        println!("✓ Concurrent SSH tunnels work");
    }
}
