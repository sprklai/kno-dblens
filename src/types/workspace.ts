export interface Workspace {
    id: string;
    name: string;
    database_type: string;
    connection_config: ConnectionConfig;
    created_at: string;
    last_accessed: string;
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
    };
    MySQL?: {
        host: string;
        port: number;
        database: string;
        username: string;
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
}
