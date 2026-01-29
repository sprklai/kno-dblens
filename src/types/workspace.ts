export interface Workspace {
  id: string;
  name: string;
  database_type: string;
  connection_config: ConnectionConfig;
  created_at: string;
  last_accessed: string;
  llm_provider_id?: string | null;
  llm_model_id?: string | null;
}

// SSH authentication types
export interface SshAuthPassword {
  type: "Password";
  password: string;
}

export interface SshAuthPrivateKey {
  type: "PrivateKey";
  key_path: string;
  passphrase?: string;
}

export type SshAuth = SshAuthPassword | SshAuthPrivateKey;

// SSH tunnel configuration
export interface SshConfig {
  host: string;
  port: number;
  username: string;
  auth: SshAuth;
  local_port?: number;
}

export interface ConnectionConfig {
  SQLite?: {
    path: string;
    read_only: boolean;
  };
  PostgreSQL?: {
    host: string;
    port: number;
    database: string;
    username: string;
    ssh_tunnel?: SshConfig;
  };
  MySQL?: {
    host: string;
    port: number;
    database: string;
    username: string;
    ssh_tunnel?: SshConfig;
  };
}

export interface ConnectionTestResult {
  success: boolean;
  error?: string;
  metadata?: ConnectionMetadata;
}

export interface ConnectionMetadata {
  table_count: number;
  file_size: number;
}

export interface WorkspaceResponse {
  id: string;
  name: string;
  database_type: string;
  connection_config: Record<string, unknown>;
  created_at: string;
  last_accessed: string;
  llm_provider_id?: string | null;
  llm_model_id?: string | null;
}
