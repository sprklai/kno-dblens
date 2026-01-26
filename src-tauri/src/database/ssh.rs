//! SSH tunnel support for remote database connections.
//!
//! This module provides SSH tunneling functionality to enable secure connections
//! to remote databases through SSH servers.

use crate::database::error::DbError;
use serde::{Deserialize, Serialize};
use ssh2::Session;
use std::io::{Read as IoRead, Write as IoWrite};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use tokio::sync::oneshot;
use zeroize::Zeroize;

/// SSH authentication method.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum SshAuth {
    /// Password-based authentication.
    Password {
        #[serde(skip_serializing)]
        #[serde(default = "default_empty_string")]
        password: String,
    },
    /// Private key-based authentication.
    PrivateKey {
        key_path: PathBuf,
        #[serde(skip_serializing)]
        #[serde(default)]
        passphrase: Option<String>,
    },
}

impl Default for SshAuth {
    fn default() -> Self {
        SshAuth::Password {
            password: String::new(),
        }
    }
}

fn default_empty_string() -> String {
    String::new()
}

impl Drop for SshAuth {
    fn drop(&mut self) {
        match self {
            SshAuth::Password { password } => {
                password.zeroize();
            }
            SshAuth::PrivateKey { passphrase, .. } => {
                if let Some(pass) = passphrase {
                    pass.zeroize();
                }
            }
        }
    }
}

/// SSH tunnel configuration.
#[derive(Debug, Clone, Deserialize)]
pub struct SshConfig {
    pub host: String,
    #[serde(default = "default_ssh_port")]
    pub port: u16,
    pub username: String,
    #[serde(default)]
    pub auth: SshAuth,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub local_port: Option<u16>,
}

/// Implement custom serialization to exclude password from JSON
impl serde::Serialize for SshConfig {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        use serde::ser::SerializeStruct;

        let mut state = serializer.serialize_struct("SshConfig", 4)?;
        state.serialize_field("host", &self.host)?;
        state.serialize_field("port", &self.port)?;
        state.serialize_field("username", &self.username)?;

        // Serialize auth without the actual password
        match &self.auth {
            SshAuth::Password { .. } => {
                // Send placeholder that indicates password auth without the actual password
                let placeholder = serde_json::json!({"type":"Password"});
                state.serialize_field("auth", &placeholder)?;
            }
            SshAuth::PrivateKey { key_path, .. } => {
                // Send key_path without passphrase
                let partial = serde_json::json!({"type":"PrivateKey","key_path":key_path});
                state.serialize_field("auth", &partial)?;
            }
        }

        if let Some(local_port) = &self.local_port {
            state.serialize_field("local_port", local_port)?;
        }
        state.end()
    }
}

impl Default for SshConfig {
    fn default() -> Self {
        Self {
            host: String::new(),
            port: 22,
            username: String::new(),
            auth: SshAuth::default(),
            local_port: None,
        }
    }
}

fn default_ssh_port() -> u16 {
    22
}

/// Represents an active SSH tunnel.
pub struct SshTunnel {
    local_port: u16,
    remote_host: String,
    remote_port: u16,
    shutdown_tx: Option<oneshot::Sender<()>>,
    shutdown_flag: Arc<AtomicBool>,
    thread_handle: Option<thread::JoinHandle<()>>,
}

impl SshTunnel {
    /// Get the local port that the tunnel is bound to.
    pub fn local_port(&self) -> u16 {
        self.local_port
    }

    /// Close the SSH tunnel and cleanup resources.
    pub async fn close(&mut self) -> Result<(), DbError> {
        log::info!("Closing SSH tunnel on local port {}", self.local_port);

        // Signal shutdown
        self.shutdown_flag.store(true, Ordering::SeqCst);

        // Send shutdown signal if available
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(());
        }

        // Wait for thread to finish
        if let Some(handle) = self.thread_handle.take() {
            if let Err(e) = handle.join() {
                log::error!("Error joining SSH tunnel thread: {:?}", e);
            }
        }

        log::info!("SSH tunnel closed successfully");
        Ok(())
    }
}

impl Drop for SshTunnel {
    fn drop(&mut self) {
        self.shutdown_flag.store(true, Ordering::SeqCst);
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(());
        }
    }
}

/// SSH tunnel service for managing SSH connections.
pub struct SshTunnelService;

impl SshTunnelService {
    /// Establish an SSH tunnel to a remote database server.
    ///
    /// # Arguments
    /// * `config` - SSH configuration including host, port, username, and auth
    /// * `remote_host` - The database server hostname/IP to tunnel to
    /// * `remote_port` - The database server port to tunnel to
    ///
    /// # Returns
    /// An active `SshTunnel` instance that will forward connections from a local port
    /// to the remote database server through the SSH connection.
    pub async fn establish_tunnel(
        config: &SshConfig,
        remote_host: &str,
        remote_port: u16,
    ) -> Result<SshTunnel, DbError> {
        log::info!(
            "Establishing SSH tunnel to {}:{} via {}@{}:{}",
            remote_host,
            remote_port,
            config.username,
            config.host,
            config.port
        );

        // Find available local port
        let local_port = if let Some(port) = config.local_port {
            port
        } else {
            Self::find_available_port()?
        };

        // Test SSH connection first
        Self::test_ssh_connection(config, remote_host, remote_port).await?;

        log::info!("SSH authentication successful");

        // Bind local listener
        let listener = TcpListener::bind(format!("127.0.0.1:{}", local_port))
            .map_err(|e| DbError::SshTunnel(format!("Failed to bind local port {}: {}", local_port, e)))?;

        log::info!("SSH tunnel listening on 127.0.0.1:{}", local_port);

        // Create ready-notification channel to synchronize tunnel thread startup
        let (ready_tx, ready_rx) = oneshot::channel();
        
        // Create shutdown channel
        let (shutdown_tx, mut shutdown_rx) = oneshot::channel();
        let shutdown_flag = Arc::new(AtomicBool::new(false));
        let shutdown_flag_clone = shutdown_flag.clone();

        // Clone values for thread and for return value
        let remote_host_for_thread = remote_host.to_string();
        let remote_host_for_tunnel = remote_host.to_string();
        let remote_port_clone = remote_port;
        let config_clone = config.clone();

        // Spawn tunnel thread
        let thread_handle = thread::spawn(move || {
            listener.set_nonblocking(true).ok();

            // Signal that the tunnel thread is ready to accept connections
            if let Err(_) = ready_tx.send(()) {
                log::error!("Failed to send ready signal for tunnel thread");
                return;
            }
            log::info!("SSH tunnel thread ready to accept connections on 127.0.0.1:{}", local_port);

            loop {
                // Check shutdown signal
                if shutdown_flag_clone.load(Ordering::SeqCst) {
                    log::info!("SSH tunnel shutdown signal received");
                    break;
                }

                if shutdown_rx.try_recv().is_ok() {
                    log::info!("SSH tunnel shutdown via channel");
                    break;
                }

                // Accept incoming connections
                match listener.accept() {
                    Ok((mut local_stream, addr)) => {
                        log::debug!("Accepted connection from {}", addr);

                        // Clone config for this connection
                        let config = config_clone.clone();
                        let remote_host_clone = remote_host_for_thread.clone();

                        thread::spawn(move || {
                            // Create new session for this connection
                            match Self::create_session_sync(&config) {
                                Ok(mut session) => {
                                    if let Err(e) = Self::authenticate_sync(&mut session, &config) {
                                        log::error!("SSH authentication failed: {}", e);
                                        return;
                                    }

                                    if let Err(e) = Self::handle_tunnel_connection(
                                        &session,
                                        &mut local_stream,
                                        &remote_host_clone,
                                        remote_port_clone,
                                    ) {
                                        log::error!("Tunnel connection error: {}", e);
                                    }
                                }
                                Err(e) => {
                                    log::error!("Failed to create SSH session: {}", e);
                                }
                            }
                        });
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        // No connection available, sleep briefly
                        thread::sleep(std::time::Duration::from_millis(100));
                    }
                    Err(e) => {
                        log::error!("Error accepting connection: {}", e);
                        break;
                    }
                }
            }

            log::info!("SSH tunnel thread exiting");
        });

        // Wait for tunnel thread to be ready before returning
        log::info!("Waiting for SSH tunnel thread to become ready...");
        match tokio::time::timeout(
            std::time::Duration::from_secs(2),
            ready_rx
        ).await {
            Ok(Ok(())) => {
                log::info!("SSH tunnel thread is ready and accepting connections");
            }
            Ok(Err(_)) => {
                return Err(DbError::SshTunnel("Tunnel thread ready channel closed unexpectedly".to_string()));
            }
            Err(_) => {
                return Err(DbError::SshTunnel("Tunnel thread startup timeout (2s)".to_string()));
            }
        }
        
        log::info!("SSH tunnel successfully established on 127.0.0.1:{}", local_port);

        Ok(SshTunnel {
            local_port,
            remote_host: remote_host_for_tunnel,
            remote_port,
            shutdown_tx: Some(shutdown_tx),
            shutdown_flag,
            thread_handle: Some(thread_handle),
        })
    }

    /// Test SSH authentication only (without TCP forwarding test).
    ///
    /// Use this for quick credential validation before setting up a full connection.
    pub async fn test_ssh_authentication(config: &SshConfig) -> Result<(), DbError> {
        log::info!(
            "Testing SSH authentication to {}@{}:{}",
            config.username, config.host, config.port
        );

        let mut session = Self::create_session(config).await?;
        Self::authenticate(&mut session, config).await?;

        log::info!("SSH authentication successful");
        Ok(())
    }

    /// Test SSH connection and TCP forwarding capability without creating a tunnel.
    ///
    /// This verifies:
    /// 1. SSH authentication works
    /// 2. TCP forwarding is enabled on the SSH server
    /// 3. The remote host:port is reachable from the SSH server
    pub async fn test_ssh_connection(
        config: &SshConfig,
        remote_host: &str,
        remote_port: u16,
    ) -> Result<(), DbError> {
        log::info!("Testing SSH connection to {}@{}:{}", config.username, config.host, config.port);

        let mut session = Self::create_session(config).await?;
        Self::authenticate(&mut session, config).await?;

        log::info!("SSH connection test successful");

        // Test TCP forwarding capability
        log::info!(
            "Testing TCP forwarding to {}:{}",
            remote_host,
            remote_port
        );
        
        Self::test_tcp_forwarding(&session, remote_host, remote_port)?;
        
        log::info!("TCP forwarding test successful");
        Ok(())
    }

    /// Test if TCP forwarding is available by attempting to open a direct-tcpip channel.
    fn test_tcp_forwarding(
        session: &Session,
        remote_host: &str,
        remote_port: u16,
    ) -> Result<(), DbError> {
        // Try to open a channel - this will fail if TCP forwarding is disabled
        let _channel = session
            .channel_direct_tcpip(remote_host, remote_port, None)
            .map_err(|e| {
                // Parse the error to provide specific guidance
                let error_str = e.to_string();
                
                if error_str.contains("administratively prohibited")
                    || error_str.contains("Channel open failure") {
                    DbError::SshTunnel(format!(
                        "SSH server refused TCP forwarding to {}:{} (administratively prohibited).\n\
                        This is typically caused by SSH server configuration restrictions.",
                        remote_host, remote_port
                    ))
                } else if error_str.contains("Unknown channel")
                    || error_str.contains("not supported") {
                    DbError::SshTunnel(format!(
                        "SSH server does not support TCP forwarding.\n\
                        The 'direct-tcpip' channel type is disabled or not implemented."
                    ))
                } else {
                    DbError::SshTunnel(format!(
                        "Failed to open TCP forwarding channel: {}",
                        e
                    ))
                }
            })?;

        // Channel opened successfully - TCP forwarding is available
        // Note: The channel will be closed when dropped
        Ok(())
    }

    /// Create an SSH session (async wrapper).
    async fn create_session(config: &SshConfig) -> Result<Session, DbError> {
        Self::create_session_sync(config)
    }

    /// Create an SSH session (synchronous).
    fn create_session_sync(config: &SshConfig) -> Result<Session, DbError> {
        let tcp = TcpStream::connect(format!("{}:{}", config.host, config.port))
            .map_err(|e| DbError::SshConnection(format!("Failed to connect to SSH server: {}", e)))?;

        let mut session = Session::new()
            .map_err(|e| DbError::SshConnection(format!("Failed to create SSH session: {}", e)))?;

        session.set_tcp_stream(tcp);
        session.handshake()
            .map_err(|e| DbError::SshConnection(format!("SSH handshake failed: {}", e)))?;

        Ok(session)
    }

    /// Authenticate the SSH session (async wrapper).
    async fn authenticate(session: &mut Session, config: &SshConfig) -> Result<(), DbError> {
        Self::authenticate_sync(session, config)
    }

    /// Authenticate the SSH session (synchronous).
    fn authenticate_sync(session: &mut Session, config: &SshConfig) -> Result<(), DbError> {
        match &config.auth {
            SshAuth::Password { password } => {
                session
                    .userauth_password(&config.username, password)
                    .map_err(|e| DbError::SshAuth(format!("Password authentication failed: {}", e)))?;
            }
            SshAuth::PrivateKey { key_path, passphrase } => {
                // Validate key file exists
                if !key_path.exists() {
                    return Err(DbError::SshKey(format!(
                        "Private key file not found: {}",
                        key_path.display()
                    )));
                }

                // Check key file permissions on Unix
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    let metadata = std::fs::metadata(key_path)
                        .map_err(|e| DbError::SshKey(format!("Failed to read key file metadata: {}", e)))?;
                    let mode = metadata.permissions().mode();
                    if mode & 0o077 != 0 {
                        log::warn!(
                            "Private key file {} has overly permissive permissions: {:o}. Should be 0600.",
                            key_path.display(),
                            mode & 0o777
                        );
                    }
                }

                // Authenticate with key
                let passphrase_ref = passphrase.as_deref();
                session
                    .userauth_pubkey_file(&config.username, None, key_path, passphrase_ref)
                    .map_err(|e| DbError::SshAuth(format!("Public key authentication failed: {}", e)))?;
            }
        }

        if !session.authenticated() {
            return Err(DbError::SshAuth("Authentication failed".to_string()));
        }

        Ok(())
    }

    /// Handle a single tunnel connection.
    fn handle_tunnel_connection(
        session: &Session,
        local_stream: &mut TcpStream,
        remote_host: &str,
        remote_port: u16,
    ) -> Result<(), DbError> {
        // Open channel to remote host
        let mut channel = session
            .channel_direct_tcpip(remote_host, remote_port, None)
            .map_err(|e| DbError::SshTunnel(format!("Failed to open SSH channel: {}", e)))?;

        log::debug!("Opened SSH channel to {}:{}", remote_host, remote_port);

        // Set non-blocking mode
        local_stream.set_nonblocking(true).ok();

        let mut local_buf = [0u8; 8192];
        let mut remote_buf = [0u8; 8192];

        loop {
            // Forward local -> remote
            match local_stream.read(&mut local_buf) {
                Ok(0) => {
                    // Connection closed
                    break;
                }
                Ok(n) => {
                    if let Err(e) = channel.write_all(&local_buf[..n]) {
                        log::error!("Failed to write to SSH channel: {}", e);
                        break;
                    }
                    channel.flush().ok();
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    // No data available
                }
                Err(e) => {
                    log::error!("Error reading from local stream: {}", e);
                    break;
                }
            }

            // Forward remote -> local
            match channel.read(&mut remote_buf) {
                Ok(0) => {
                    // Remote closed
                    break;
                }
                Ok(n) => {
                    if let Err(e) = local_stream.write_all(&remote_buf[..n]) {
                        log::error!("Failed to write to local stream: {}", e);
                        break;
                    }
                    local_stream.flush().ok();
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    // No data available
                }
                Err(e) => {
                    log::error!("Error reading from SSH channel: {}", e);
                    break;
                }
            }

            // Check if channel is EOF or closed
            if channel.eof() {
                break;
            }

            // Small sleep to prevent busy loop
            thread::sleep(std::time::Duration::from_millis(10));
        }

        log::debug!("SSH tunnel connection closed");
        Ok(())
    }

    /// Find an available local port for tunnel binding.
    fn find_available_port() -> Result<u16, DbError> {
        // Bind to port 0 to let OS assign an available port
        let listener = TcpListener::bind("127.0.0.1:0")
            .map_err(|e| DbError::SshTunnel(format!("Failed to find available port: {}", e)))?;

        let port = listener.local_addr()
            .map_err(|e| DbError::SshTunnel(format!("Failed to get local address: {}", e)))?
            .port();

        Ok(port)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_find_available_port() {
        let port = SshTunnelService::find_available_port().unwrap();
        assert!(port > 0);
    }

    #[test]
    fn test_ssh_config_serialization() {
        let config = SshConfig {
            host: "example.com".to_string(),
            port: 22,
            username: "user".to_string(),
            auth: SshAuth::Password {
                password: "secret".to_string(),
            },
            local_port: Some(5432),
        };

        let json = serde_json::to_string(&config).unwrap();
        assert!(!json.contains("secret"));
    }

    #[test]
    fn test_default_ssh_port() {
        assert_eq!(default_ssh_port(), 22);
    }
}
