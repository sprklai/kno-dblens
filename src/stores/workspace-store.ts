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
      sshTunnel?: SshConfig;
    };

type TestConnectionParams =
  | { databaseType: "SQLite"; dbPath: string }
  | {
      databaseType: "PostgreSQL" | "MySQL";
      host: string;
      port: number;
      database: string;
      username: string;
      password?: string;
      sshTunnel?: SshConfig;
    };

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
        connection_config:
          ws.connection_config as Workspace["connection_config"],
        created_at: ws.created_at,
        last_accessed: ws.last_accessed,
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
            sshTunnel: params.sshTunnel ?? null,
          }
        );
      }

      const newWorkspace: Workspace = {
        id: workspace.id,
        name: workspace.name,
        database_type: workspace.database_type,
        connection_config:
          workspace.connection_config as Workspace["connection_config"],
        created_at: workspace.created_at,
        last_accessed: workspace.last_accessed,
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
        connection_config:
          workspace.connection_config as Workspace["connection_config"],
        created_at: workspace.created_at,
        last_accessed: workspace.last_accessed,
      };

      set((state) => ({
        workspaces: state.workspaces.map((ws) =>
          ws.id === id ? updatedWorkspace : ws
        ),
        activeWorkspaceId: id,
        connectionStatus: "connected",
        isLoading: false,
        _hasLoadedInitialWorkspace: true,
        _userIntentionallyDisconnected: false,
      }));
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
        connection_config:
          workspace.connection_config as Workspace["connection_config"],
        created_at: workspace.created_at,
        last_accessed: workspace.last_accessed,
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
          ssh_tunnel: params.sshTunnel ?? null,
        }
      );

      const updatedWorkspace: Workspace = {
        id: workspace.id,
        name: workspace.name,
        database_type: workspace.database_type,
        connection_config:
          workspace.connection_config as Workspace["connection_config"],
        created_at: workspace.created_at,
        last_accessed: workspace.last_accessed,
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

      if (params.databaseType === "SQLite") {
        result = await invoke<ConnectionTestResult>("test_connection_command", {
          dbPath: params.dbPath,
        });
      } else {
        result = await invoke<ConnectionTestResult>("test_connection_command", {
          databaseType: params.databaseType,
          host: params.host,
          port: params.port,
          database: params.database,
          username: params.username,
          password: params.password ?? null,
          sshTunnel: params.sshTunnel ?? null,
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
          _userIntentionallyDisconnected: true
        });
      } catch (error) {
        set({
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  },

  refreshConnectionStatus: async () => {
    const { activeWorkspaceId, workspaces } = get();
    if (!activeWorkspaceId) return;

    const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);
    if (!activeWorkspace) return;

    set({ connectionStatus: "connecting" });

    try {
      const config = activeWorkspace.connection_config;
      let result: ConnectionTestResult;

      if (activeWorkspace.database_type === "SQLite") {
        const testParams: TestConnectionParams = {
          databaseType: "SQLite",
          dbPath: config.SQLite?.path || "",
        };
        result = await get().testConnection(testParams);
      } else if (activeWorkspace.database_type === "PostgreSQL") {
        const testParams: TestConnectionParams = {
          databaseType: "PostgreSQL",
          host: config.PostgreSQL?.host || "",
          port: config.PostgreSQL?.port || 5432,
          database: config.PostgreSQL?.database || "",
          username: config.PostgreSQL?.username || "",
          password: undefined,
          sshTunnel: config.PostgreSQL?.ssh_tunnel,
        };
        result = await get().testConnection(testParams);
      } else {
        const testParams: TestConnectionParams = {
          databaseType: "MySQL",
          host: config.MySQL?.host || "",
          port: config.MySQL?.port || 3306,
          database: config.MySQL?.database || "",
          username: config.MySQL?.username || "",
          password: undefined,
          sshTunnel: config.MySQL?.ssh_tunnel,
        };
        result = await get().testConnection(testParams);
      }

      if (result.success) {
        set({ connectionStatus: "connected", _userIntentionallyDisconnected: false });
      } else {
        set({
          connectionStatus: "disconnected",
          error: result.error || "Connection test failed",
        });
      }
    } catch (error) {
      set({
        connectionStatus: "disconnected",
        error: error instanceof Error ? error.message : "Failed to refresh connection status",
      });
    }
  },

  clearError: () => set({ error: null }),
}));
