import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import type {
  ConnectionTestResult,
  SshConfig,
  Workspace,
  WorkspaceResponse,
} from "@/types/workspace";

type CreateWorkspaceParams =
  | { name: string; databaseType: "SQLite"; dbPath: string }
  | {
      name: string;
      databaseType: "PostgreSQL" | "MySQL";
      host: string;
      port: number;
      database: string;
      username: string;
      password?: string;
      useSsl?: boolean;
      sshTunnel?: SshConfig;
    }
  | {
      name: string;
      databaseType: "MongoDB";
      host: string;
      port: number;
      database: string;
      username?: string;
      password?: string;
      authDatabase?: string;
      useTls?: boolean;
      sshTunnel?: SshConfig;
    };

type TestConnectionParams =
  | { databaseType: "SQLite"; dbPath: string; workspaceId?: string }
  | {
      databaseType: "PostgreSQL" | "MySQL";
      host: string;
      port: number;
      database: string;
      username: string;
      password?: string;
      useSsl?: boolean;
      sshTunnel?: SshConfig;
      workspaceId?: string;
    }
  | {
      databaseType: "MongoDB";
      host: string;
      port: number;
      database: string;
      username?: string;
      password?: string;
      authDatabase?: string;
      useTls?: boolean;
      sshTunnel?: SshConfig;
      workspaceId?: string;
    }
  | { workspaceId: string };

/**
 * Transform connection config from Rust tagged enum format to frontend nested format.
 *
 * Rust serializes with #[serde(tag = "type")]:
 *   { "type": "SQLite", "path": "...", "read_only": true }
 *
 * Frontend expects:
 *   { "SQLite": { "path": "...", "read_only": true } }
 */
function transformConnectionConfig(
  config: Record<string, unknown>
): Workspace["connection_config"] {
  const type = config.type as string;

  if (type === "SQLite") {
    return {
      SQLite: {
        path: config.path as string,
        read_only: config.read_only as boolean,
      },
    };
  }

  if (type === "PostgreSQL") {
    const result: Workspace["connection_config"] = {
      PostgreSQL: {
        host: config.host as string,
        port: config.port as number,
        database: config.database as string,
        username: config.username as string,
      },
    };

    // Handle SSH tunnel if present
    if (config.ssh_tunnel) {
      result.PostgreSQL!.ssh_tunnel = transformSshConfig(
        config.ssh_tunnel as Record<string, unknown>
      );
    }

    return result;
  }

  if (type === "MySQL") {
    const result: Workspace["connection_config"] = {
      MySQL: {
        host: config.host as string,
        port: config.port as number,
        database: config.database as string,
        username: config.username as string,
      },
    };

    // Handle SSH tunnel if present
    if (config.ssh_tunnel) {
      result.MySQL!.ssh_tunnel = transformSshConfig(
        config.ssh_tunnel as Record<string, unknown>
      );
    }

    return result;
  }

  if (type === "MongoDB") {
    const result: Workspace["connection_config"] = {
      MongoDB: {
        uri: (config.uri as string) || "",
        database: config.database as string,
        authDatabase: config.auth_database as string | undefined,
        username: config.username as string | undefined,
        authMechanism: config.auth_mechanism as
          | "SCRAM_SHA_1"
          | "SCRAM_SHA_256"
          | "MONGODB_X509"
          | "GSSAPI"
          | "PLAIN"
          | undefined,
        useTls: config.use_tls as boolean | undefined,
        tlsAllowInvalidCertificates: config.tls_allow_invalid_certificates as
          | boolean
          | undefined,
        connectTimeoutMs: config.connect_timeout_ms as number | undefined,
      },
    };

    // Handle SSH tunnel if present
    if (config.ssh_tunnel) {
      result.MongoDB!.sshTunnel = transformSshConfig(
        config.ssh_tunnel as Record<string, unknown>
      );
    }

    return result;
  }

  // Fallback for unknown types
  return {};
}

/**
 * Transform SSH config from Rust format to frontend format.
 */
function transformSshConfig(sshConfig: Record<string, unknown>): SshConfig {
  const authType = (sshConfig.auth as Record<string, unknown>).type as string;

  return {
    host: sshConfig.host as string,
    port: sshConfig.port as number,
    username: sshConfig.username as string,
    local_port: (sshConfig.local_port as number | undefined) ?? undefined,
    auth:
      authType === "Password"
        ? {
            type: "Password",
            password: (sshConfig.auth as Record<string, unknown>)
              .password as string,
          }
        : {
            type: "PrivateKey",
            key_path: (sshConfig.auth as Record<string, unknown>)
              .key_path as string,
            passphrase: (sshConfig.auth as Record<string, unknown>)
              .passphrase as string | undefined,
          },
  };
}

interface WorkspaceState {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  connectionStatus: "connected" | "disconnected" | "connecting";
  isLoading: boolean;
  error: string | null;
  _hasLoadedInitialWorkspace: boolean; // Track if we've set initial workspace
  _userIntentionallyDisconnected: boolean; // Track if user clicked disconnect

  // Actions
  loadWorkspaces: () => Promise<void>;
  createWorkspace: (params: CreateWorkspaceParams) => Promise<string>;
  switchWorkspace: (id: string) => Promise<void>;
  renameWorkspace: (id: string, newName: string) => Promise<void>;
  updateWorkspaceConnection: (params: {
    workspaceId: string;
    name?: string;
    databaseType?: "PostgreSQL" | "MySQL";
    dbPath?: string;
    host?: string;
    port?: number;
    database?: string;
    username?: string;
    password?: string;
    useSsl?: boolean;
    sshTunnel?: SshConfig;
  }) => Promise<void>;
  deleteWorkspace: (id: string) => Promise<void>;
  testConnection: (
    params: TestConnectionParams
  ) => Promise<ConnectionTestResult>;
  testSshConnection: (sshConfig: SshConfig) => Promise<void>;
  disconnect: () => Promise<void>;
  refreshConnectionStatus: () => Promise<void>;
  clearError: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  activeWorkspaceId: null,
  connectionStatus: "disconnected",
  isLoading: false,
  error: null,
  _hasLoadedInitialWorkspace: false,
  _userIntentionallyDisconnected: false,

  loadWorkspaces: async () => {
    set({ isLoading: true, error: null });
    try {
      const workspaces = await invoke<WorkspaceResponse[]>(
        "list_workspaces_command"
      );

      // Convert WorkspaceResponse to Workspace
      const parsedWorkspaces: Workspace[] = workspaces.map((ws) => ({
        id: ws.id,
        name: ws.name,
        database_type: ws.database_type,
        connection_config: transformConnectionConfig(
          ws.connection_config as Record<string, unknown>
        ),
        created_at: ws.created_at,
        last_accessed: ws.last_accessed,
        llm_provider_id: ws.llm_provider_id,
        llm_model_id: ws.llm_model_id,
      }));

      set({ workspaces: parsedWorkspaces, isLoading: false });

      // Set active workspace to the most recently accessed one ONLY on initial load
      // Don't auto-reconnect if user intentionally disconnected
      if (
        parsedWorkspaces.length > 0 &&
        !get()._hasLoadedInitialWorkspace &&
        !get().activeWorkspaceId &&
        !get()._userIntentionallyDisconnected
      ) {
        set({
          activeWorkspaceId: parsedWorkspaces[0].id,
          connectionStatus: "connected",
          _hasLoadedInitialWorkspace: true,
        });
      }
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
    }
  },

  createWorkspace: async (params: CreateWorkspaceParams) => {
    set({ isLoading: true, error: null, connectionStatus: "connecting" });
    try {
      let workspace: WorkspaceResponse;

      if (params.databaseType === "SQLite") {
        workspace = await invoke<WorkspaceResponse>(
          "create_workspace_command",
          {
            name: params.name,
            dbPath: params.dbPath,
          }
        );
      } else if (params.databaseType === "MongoDB") {
        workspace = await invoke<WorkspaceResponse>(
          "create_workspace_command",
          {
            name: params.name,
            databaseType: "MongoDB",
            host: params.host,
            port: params.port,
            database: params.database,
            username: params.username ?? null,
            password: params.password ?? null,
            authDatabase: params.authDatabase ?? "admin",
            useTls: params.useTls ?? false,
            sshTunnel: params.sshTunnel ?? null,
          }
        );
      } else {
        workspace = await invoke<WorkspaceResponse>(
          "create_workspace_command",
          {
            name: params.name,
            databaseType: params.databaseType,
            host: params.host,
            port: params.port,
            database: params.database,
            username: params.username,
            password: params.password ?? null,
            useSsl: params.useSsl ?? false,
            sshTunnel: params.sshTunnel ?? null,
          }
        );
      }

      const newWorkspace: Workspace = {
        id: workspace.id,
        name: workspace.name,
        database_type: workspace.database_type,
        connection_config: transformConnectionConfig(
          workspace.connection_config as Record<string, unknown>
        ),
        created_at: workspace.created_at,
        last_accessed: workspace.last_accessed,
        llm_provider_id: workspace.llm_provider_id,
        llm_model_id: workspace.llm_model_id,
      };

      set((state) => ({
        workspaces: [newWorkspace, ...state.workspaces],
        activeWorkspaceId: newWorkspace.id,
        connectionStatus: "connected",
        isLoading: false,
        _hasLoadedInitialWorkspace: true,
        _userIntentionallyDisconnected: false,
      }));

      return newWorkspace.id;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
        connectionStatus: "disconnected",
      });
      throw error;
    }
  },

  switchWorkspace: async (id: string) => {
    set({ isLoading: true, error: null, connectionStatus: "connecting" });
    try {
      const workspace = await invoke<WorkspaceResponse>(
        "switch_workspace_command",
        {
          workspaceId: id,
        }
      );

      const updatedWorkspace: Workspace = {
        id: workspace.id,
        name: workspace.name,
        database_type: workspace.database_type,
        connection_config: transformConnectionConfig(
          workspace.connection_config as Record<string, unknown>
        ),
        created_at: workspace.created_at,
        last_accessed: workspace.last_accessed,
        llm_provider_id: workspace.llm_provider_id,
        llm_model_id: workspace.llm_model_id,
      };

      // First, update the workspace data and set active workspace
      set((state) => ({
        workspaces: state.workspaces.map((ws) =>
          ws.id === id ? updatedWorkspace : ws
        ),
        activeWorkspaceId: id,
        _hasLoadedInitialWorkspace: true,
        _userIntentionallyDisconnected: false,
        // Keep connectionStatus as "connecting" and isLoading as true
        // until we verify the actual connection
      }));

      // Now actually test the connection to verify it's reachable
      await get().refreshConnectionStatus();

      // refreshConnectionStatus will set the final connectionStatus
      // and isLoading based on the actual test result
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
        connectionStatus: "disconnected",
      });
      throw error;
    }
  },

  renameWorkspace: async (id: string, newName: string) => {
    set({ isLoading: true, error: null });
    try {
      const workspace = await invoke<WorkspaceResponse>(
        "rename_workspace_command",
        {
          workspaceId: id,
          newName,
        }
      );

      const updatedWorkspace: Workspace = {
        id: workspace.id,
        name: workspace.name,
        database_type: workspace.database_type,
        connection_config: transformConnectionConfig(
          workspace.connection_config as Record<string, unknown>
        ),
        created_at: workspace.created_at,
        last_accessed: workspace.last_accessed,
        llm_provider_id: workspace.llm_provider_id,
        llm_model_id: workspace.llm_model_id,
      };

      set((state) => ({
        workspaces: state.workspaces.map((ws) =>
          ws.id === id ? updatedWorkspace : ws
        ),
        isLoading: false,
      }));
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  updateWorkspaceConnection: async (params: {
    workspaceId: string;
    name?: string;
    databaseType?: "PostgreSQL" | "MySQL";
    dbPath?: string;
    host?: string;
    port?: number;
    database?: string;
    username?: string;
    password?: string;
    useSsl?: boolean;
    sshTunnel?: SshConfig;
  }) => {
    set({ isLoading: true, error: null });
    try {
      const workspace = await invoke<WorkspaceResponse>(
        "update_workspace_connection_command",
        {
          workspaceId: params.workspaceId,
          new_name: params.name ?? null,
          database_type: params.databaseType ?? null,
          db_path: params.dbPath ?? null,
          host: params.host ?? null,
          port: params.port ?? null,
          database: params.database ?? null,
          username: params.username ?? null,
          password: params.password ?? null,
          useSsl: params.useSsl ?? false,
          ssh_tunnel: params.sshTunnel ?? null,
        }
      );

      const updatedWorkspace: Workspace = {
        id: workspace.id,
        name: workspace.name,
        database_type: workspace.database_type,
        connection_config: transformConnectionConfig(
          workspace.connection_config as Record<string, unknown>
        ),
        created_at: workspace.created_at,
        last_accessed: workspace.last_accessed,
        llm_provider_id: workspace.llm_provider_id,
        llm_model_id: workspace.llm_model_id,
      };

      set((state) => ({
        workspaces: state.workspaces.map((ws) =>
          ws.id === params.workspaceId ? updatedWorkspace : ws
        ),
        isLoading: false,
      }));
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  deleteWorkspace: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      await invoke("delete_workspace_command", {
        workspaceId: id,
      });

      const { workspaces, activeWorkspaceId } = get();
      const newWorkspaces = workspaces.filter((ws) => ws.id !== id);

      set({
        workspaces: newWorkspaces,
        activeWorkspaceId:
          activeWorkspaceId === id
            ? newWorkspaces[0]?.id || null
            : activeWorkspaceId,
        connectionStatus:
          activeWorkspaceId === id && newWorkspaces.length === 0
            ? "disconnected"
            : get().connectionStatus,
        isLoading: false,
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  testConnection: async (params: TestConnectionParams) => {
    try {
      let result: ConnectionTestResult;

      // Handle workspaceId-only case (for testing existing workspaces)
      if ("workspaceId" in params && !("databaseType" in params)) {
        result = await invoke<ConnectionTestResult>("test_connection_command", {
          workspaceId: params.workspaceId,
        });
      } else if (params.databaseType === "SQLite") {
        result = await invoke<ConnectionTestResult>("test_connection_command", {
          dbPath: params.dbPath,
          workspaceId: params.workspaceId,
        });
      } else if (params.databaseType === "MongoDB") {
        result = await invoke<ConnectionTestResult>("test_connection_command", {
          databaseType: "MongoDB",
          host: params.host,
          port: params.port,
          database: params.database,
          username: params.username ?? null,
          password: params.password ?? null,
          authDatabase: params.authDatabase ?? "admin",
          useTls: params.useTls ?? false,
          sshTunnel: params.sshTunnel ?? null,
          workspaceId: params.workspaceId,
        });
      } else {
        result = await invoke<ConnectionTestResult>("test_connection_command", {
          databaseType: params.databaseType,
          host: params.host,
          port: params.port,
          database: params.database,
          username: params.username,
          password: params.password ?? null,
          useSsl: params.useSsl ?? false,
          sshTunnel: params.sshTunnel ?? null,
          workspaceId: params.workspaceId,
        });
      }

      return result;
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : "Connection test failed"
      );
    }
  },

  testSshConnection: async (sshConfig: SshConfig) => {
    try {
      const result = await invoke<ConnectionTestResult>(
        "test_ssh_connection_command",
        { sshConfig }
      );

      if (!result.success) {
        throw new Error(result.error || "SSH connection failed");
      }
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : "SSH connection test failed"
      );
    }
  },

  disconnect: async () => {
    const { activeWorkspaceId } = get();
    if (activeWorkspaceId) {
      try {
        await invoke("disconnect_workspace_command", {
          workspaceId: activeWorkspaceId,
        });
        set({
          connectionStatus: "disconnected",
          _userIntentionallyDisconnected: true,
        });
      } catch (error) {
        set({
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  },

  refreshConnectionStatus: async () => {
    const { activeWorkspaceId } = get();
    if (!activeWorkspaceId) return;

    set({ connectionStatus: "connecting", isLoading: true });

    try {
      // Pass workspaceId to backend so it can load credentials from keyring
      const result = await get().testConnection({
        workspaceId: activeWorkspaceId,
      });

      if (result.success) {
        set({
          connectionStatus: "connected",
          isLoading: false,
          _userIntentionallyDisconnected: false,
        });
      } else {
        set({
          connectionStatus: "disconnected",
          isLoading: false,
          error: result.error || "Connection test failed",
        });
      }
    } catch (error) {
      set({
        connectionStatus: "disconnected",
        isLoading: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to refresh connection status",
      });
    }
  },

  clearError: () => set({ error: null }),
}));
