import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";

import type { ConnectionMethodType } from "@/types/database-registry";
import type { SshConfig, Workspace } from "@/types/workspace";

import {
  ConnectionMethodSelector,
  DatabaseSelector,
  DynamicDatabaseForm,
  SshTunnelConfig,
  type ConnectionInputMode,
} from "@/components/connection-methods";
import { FileBrowserDialog } from "@/components/FileBrowserDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  parseConnectionString,
  supportsConnectionString,
} from "@/lib/connection-string-utils";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  Shield,
} from "@/lib/icons";
import { getSupabasePort } from "@/lib/supabase-utils";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";
import {
  ConnectionMethodType as CMT,
  DatabaseType,
  DATABASE_REGISTRY,
} from "@/types/database-registry";

interface ConnectionDialogV2Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Optional workspace to edit - if provided, dialog operates in edit mode */
  workspace?: Workspace;
}

/**
 * Database-agnostic connection dialog using the registry architecture.
 *
 * This dialog is future-proof - adding a new database type requires only:
 * 1. Backend: Implement DatabaseProvider trait
 * 2. Frontend: Add entry to DATABASE_REGISTRY
 *
 * No UI code changes needed!
 *
 * Supports both create and edit modes - pass a `workspace` prop to edit.
 */
export function ConnectionDialogV2({
  open,
  onOpenChange,
  workspace,
}: ConnectionDialogV2Props) {
  const {
    createWorkspace,
    testConnection,
    testSshConnection,
    updateWorkspaceConnection,
  } = useWorkspaceStore();

  const isEditMode = !!workspace;

  // Form state
  const [workspaceName, setWorkspaceName] = useState("");
  const [selectedDatabaseType, setSelectedDatabaseType] =
    useState<DatabaseType>(DatabaseType.SQLite);
  const [databaseConfig, setDatabaseConfig] = useState<Record<string, unknown>>(
    {}
  );
  const [selectedConnectionMethod, setSelectedConnectionMethod] =
    useState<ConnectionMethodType>(CMT.LocalFile);

  // SSH tunnel state
  const [useSshTunnel, setUseSshTunnel] = useState(false);
  const [sshConfig, setSshConfig] = useState<SshConfig | undefined>();

  // UI state
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Tab state for SSH tunnel view
  const [activeTab, setActiveTab] = useState<"connection" | "ssh">(
    "connection"
  );

  // Input mode state for connection string vs individual fields
  const [inputMode, setInputMode] = useState<ConnectionInputMode>("fields");

  // File browser dialog state
  const [isFileBrowserOpen, setIsFileBrowserOpen] = useState(false);

  // Load existing workspace data when editing
  useEffect(() => {
    async function loadWorkspaceData() {
      // If dialog is closed, reset to defaults
      if (!open) {
        setWorkspaceName("");
        setSelectedDatabaseType(DatabaseType.SQLite);
        setDatabaseConfig({});
        setSelectedConnectionMethod(CMT.LocalFile);
        setUseSshTunnel(false);
        setSshConfig(undefined);
        setTestResult(null);
        setErrors({});
        setActiveTab("connection");
        setInputMode("fields");
        // Reset connection string tracking refs
        prevSupabaseMode.current = "";
        lastParsedConnectionString.current = "";
        return;
      }

      // If dialog is open but no workspace (create mode), reset to defaults
      if (!workspace) {
        setWorkspaceName("");
        setSelectedDatabaseType(DatabaseType.SQLite);
        setDatabaseConfig({});
        setSelectedConnectionMethod(CMT.LocalFile);
        setUseSshTunnel(false);
        setSshConfig(undefined);
        setTestResult(null);
        setErrors({});
        setActiveTab("connection");
        setInputMode("fields");
        // Reset connection string tracking refs
        prevSupabaseMode.current = "";
        lastParsedConnectionString.current = "";
        return;
      }

      // Load connection details from Tauri store for SSH config
      let storeDetails: any = null;
      try {
        storeDetails = await invoke("load_connection_details_command", {
          workspaceId: workspace.id,
        });
      } catch (error) {
        console.warn("Failed to load connection details from store:", error);
      }

      // Check if SSH credentials exist in keyring
      let sshCredentialsExist = false;
      if (
        storeDetails?.sshEnabled ||
        workspace.connection_config.PostgreSQL?.ssh_tunnel ||
        workspace.connection_config.MySQL?.ssh_tunnel
      ) {
        try {
          const creds = await invoke<{
            hasPassword?: boolean;
            hasPassphrase?: boolean;
          }>("get_ssh_credentials_command", {
            workspaceId: workspace.id,
          });
          sshCredentialsExist =
            creds?.hasPassword || creds?.hasPassphrase || false;
        } catch (error) {
          console.warn("Failed to check SSH credentials:", error);
        }
      }

      // Set workspace name
      setWorkspaceName(workspace.name);

      // Map database type from workspace to registry type
      const dbType = workspace.database_type as DatabaseType;
      setSelectedDatabaseType(dbType);

      // Set connection method based on SSH tunnel presence
      const hasSshTunnel =
        workspace.connection_config.PostgreSQL?.ssh_tunnel ||
        workspace.connection_config.MySQL?.ssh_tunnel;
      setSelectedConnectionMethod(hasSshTunnel ? CMT.SshTunnel : CMT.LocalFile);

      // Load database-specific config
      const newConfig: Record<string, unknown> = {};

      if (workspace.connection_config.SQLite) {
        const sqlite = workspace.connection_config.SQLite;
        newConfig.path = sqlite.path;
        setUseSshTunnel(false);
        setSshConfig(undefined);
      } else if (workspace.connection_config.PostgreSQL) {
        const pg = workspace.connection_config.PostgreSQL;
        newConfig.host = pg.host;
        newConfig.port = pg.port;
        newConfig.database = pg.database;
        newConfig.username = pg.username;
        // Password is never pre-populated for security

        // Handle SSH tunnel from connection config or store details
        if (pg.ssh_tunnel) {
          setUseSshTunnel(true);
          setSshConfig(pg.ssh_tunnel);
        } else if (storeDetails?.sshEnabled && sshCredentialsExist) {
          setUseSshTunnel(true);
          setSshConfig({
            host: storeDetails.sshHost || "",
            port: storeDetails.sshPort || 22,
            username: storeDetails.sshUsername || "",
            auth: {
              type: "Password",
              password: "", // Password not stored, user must re-enter
            },
          });
        } else {
          setUseSshTunnel(false);
          setSshConfig(undefined);
        }
      } else if (workspace.connection_config.MySQL) {
        const mysql = workspace.connection_config.MySQL;
        newConfig.host = mysql.host;
        newConfig.port = mysql.port;
        newConfig.database = mysql.database;
        newConfig.username = mysql.username;
        // Password is never pre-populated for security

        // Handle SSH tunnel from connection config or store details
        if (mysql.ssh_tunnel) {
          setUseSshTunnel(true);
          setSshConfig(mysql.ssh_tunnel);
        } else if (storeDetails?.sshEnabled && sshCredentialsExist) {
          setUseSshTunnel(true);
          setSshConfig({
            host: storeDetails.sshHost || "",
            port: storeDetails.sshPort || 22,
            username: storeDetails.sshUsername || "",
            auth: {
              type: "Password",
              password: "", // Password not stored, user must re-enter
            },
          });
        } else {
          setUseSshTunnel(false);
          setSshConfig(undefined);
        }
      }

      setDatabaseConfig(newConfig);
      setTestResult(null);
      setErrors({});
    }

    loadWorkspaceData();
  }, [open, workspace]);

  // Track previous mode for Supabase auto-fill logic
  const prevSupabaseMode = useRef<string>("");

  // Track the last parsed connection string to avoid redundant parsing (for all database types)
  const lastParsedConnectionString = useRef<string>("");

  /**
   * Generic connection string change handler - works for all database types.
   * Parses the connection string and auto-fills form fields.
   */
  const handleConfigChange = (newConfig: Record<string, unknown>) => {
    const newConnectionString = newConfig.connection_string as
      | string
      | undefined;

    // Always update config immediately
    setDatabaseConfig(newConfig);

    // Check if we should parse the connection string
    const shouldParse =
      supportsConnectionString(selectedDatabaseType) &&
      newConnectionString !== undefined &&
      newConnectionString.trim() !== "" &&
      newConnectionString !== lastParsedConnectionString.current;

    if (!shouldParse) {
      return;
    }

    // Parse asynchronously using the generic parser
    parseConnectionString(selectedDatabaseType, newConnectionString)
      .then((parsed) => {
        if (parsed.valid && Object.keys(parsed.fields).length > 0) {
          lastParsedConnectionString.current = newConnectionString;

          // Track Supabase mode for the port auto-update feature
          if (parsed.fields.supabase_mode) {
            prevSupabaseMode.current = parsed.fields.supabase_mode as string;
          }

          // Merge parsed fields into config
          setDatabaseConfig((prev) => {
            // Only merge if connection_string hasn't changed since we started parsing
            if (prev.connection_string !== newConnectionString) {
              return prev;
            }

            const merged: Record<string, unknown> = { ...prev };

            // Only update fields that were actually parsed (not undefined)
            for (const [key, value] of Object.entries(parsed.fields)) {
              if (value !== undefined) {
                // Special case: don't overwrite password with empty string
                if (key === "password" && !value) {
                  continue;
                }
                merged[key] = value;
              }
            }

            return merged;
          });
        }
      })
      .catch((error) => {
        console.warn(
          `Failed to parse ${selectedDatabaseType} connection string:`,
          error
        );
      });
  };

  // Handle Supabase mode change - auto-updates port
  const handleSupabaseModeChange = (mode: string) => {
    if (mode === prevSupabaseMode.current) return;

    prevSupabaseMode.current = mode;
    const port = getSupabasePort(
      mode as "direct" | "pooler-session" | "pooler-transaction"
    );
    setDatabaseConfig((prev) => ({
      ...prev,
      supabase_mode: mode,
      port,
    }));
  };

  const handleDatabaseTypeChange = (newType: DatabaseType) => {
    setSelectedDatabaseType(newType);

    // Initialize config with default values from registry
    const newMetadata = DATABASE_REGISTRY[newType];
    const defaultConfig: Record<string, unknown> = {};
    for (const field of newMetadata.fields) {
      if (field.default !== undefined) {
        defaultConfig[field.name] = field.default;
      }
    }
    setDatabaseConfig(defaultConfig);

    setUseSshTunnel(false);
    setSshConfig(undefined);
    setTestResult(null);
    setErrors({});
    setActiveTab("connection");
    setInputMode("fields");

    // Reset connection string tracking refs
    prevSupabaseMode.current = "";
    lastParsedConnectionString.current = "";

    // Set default connection method
    const methods = newMetadata.supportedConnectionMethods;
    setSelectedConnectionMethod(methods[0]);
  };

  const handleConnectionMethodChange = (method: ConnectionMethodType) => {
    setSelectedConnectionMethod(method);
    if (method !== CMT.SshTunnel) {
      setUseSshTunnel(false);
      setSshConfig(undefined);
    } else {
      // When switching to SSH, start on connection tab
      setActiveTab("connection");
    }
    setTestResult(null);
  };

  /**
   * Handle input mode change - when switching from connection-string to fields,
   * trigger a parse of the connection string to populate fields
   */
  const handleInputModeChange = (newMode: ConnectionInputMode) => {
    setInputMode(newMode);

    // When switching from connection-string mode to fields mode,
    // trigger a re-parse of the connection string
    if (newMode === "fields" && databaseConfig.connection_string) {
      handleConfigChange(databaseConfig);
    }
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setTestResult(null);

    try {
      const metadata = DATABASE_REGISTRY[selectedDatabaseType];

      // Validate required fields
      const missingFields = metadata.fields
        .filter((f) => f.required && !databaseConfig[f.name])
        .map((f) => f.label);

      if (missingFields.length > 0) {
        setTestResult({
          success: false,
          message: `Missing required fields: ${missingFields.join(", ")}`,
        });
        return;
      }

      // Build connection config based on database type
      // Resolve baseType for PostgreSQL-compatible databases (e.g., Supabase → PostgreSQL)
      const effectiveType = metadata.baseType || selectedDatabaseType;

      let connectionParams;
      switch (selectedDatabaseType) {
        case DatabaseType.SQLite: {
          connectionParams = {
            databaseType: "SQLite" as const,
            dbPath: databaseConfig.path as string,
          };
          break;
        }
        case DatabaseType.PostgreSQL:
        case DatabaseType.Supabase:
        case DatabaseType.Neon:
        case DatabaseType.CockroachDB:
        case DatabaseType.MySQL:
        case DatabaseType.MariaDB:
        case DatabaseType.PlanetScale: {
          // Use effectiveType for backend (variants use their base provider)
          // PostgreSQL variants: Supabase, Neon, CockroachDB
          // MySQL variants: MariaDB, PlanetScale
          connectionParams = {
            databaseType: effectiveType as "PostgreSQL" | "MySQL",
            host: databaseConfig.host as string,
            port: databaseConfig.port as number,
            database: databaseConfig.database as string,
            username: databaseConfig.username as string,
            password: databaseConfig.password as string | undefined,
            useSsl: databaseConfig.use_ssl as boolean | undefined,
            sshTunnel: useSshTunnel ? sshConfig : undefined,
          };
          break;
        }
        case DatabaseType.MongoDB: {
          connectionParams = {
            databaseType: "MongoDB" as const,
            host: databaseConfig.host as string,
            port: databaseConfig.port as number,
            database: databaseConfig.database as string,
            username: databaseConfig.username as string | undefined,
            password: databaseConfig.password as string | undefined,
            authDatabase: databaseConfig.auth_database as string | undefined,
            useTls: databaseConfig.use_tls as boolean | undefined,
            sshTunnel: useSshTunnel ? sshConfig : undefined,
          };
          break;
        }
        default:
          throw new Error(`Unsupported database type: ${selectedDatabaseType}`);
      }

      const result = await testConnection(connectionParams);

      if (result.success) {
        setTestResult({
          success: true,
          message: `Connection successful! Found ${result.metadata?.table_count || 0} tables`,
        });
      } else {
        setTestResult({
          success: false,
          message: result.error || "Connection failed",
        });
      }
    } catch (error) {
      setTestResult({
        success: false,
        message: error instanceof Error ? error.message : "Connection failed",
      });
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleTestSshConnection = async () => {
    if (!sshConfig) return;

    setTestResult(null);

    try {
      await testSshConnection(sshConfig);
      setTestResult({
        success: true,
        message: "SSH connection successful",
      });
    } catch (error) {
      setTestResult({
        success: false,
        message:
          error instanceof Error ? error.message : "SSH connection failed",
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate workspace name
    if (!workspaceName.trim()) {
      setErrors({ name: "Workspace name is required" });
      return;
    }

    // Validate database config
    const metadata = DATABASE_REGISTRY[selectedDatabaseType];
    const newErrors: Record<string, string> = {};

    for (const field of metadata.fields) {
      if (field.required && !databaseConfig[field.name]) {
        newErrors[field.name] = `${field.label} is required`;
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      if (isEditMode && workspace) {
        // EDIT MODE: Update existing workspace
        const updateParams: {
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
        } = {
          workspaceId: workspace.id,
        };

        // Only include name if changed
        if (workspaceName !== workspace.name) {
          updateParams.name = workspaceName;
        }

        // Resolve baseType for PostgreSQL-compatible databases
        const effectiveType = metadata.baseType || selectedDatabaseType;

        // Build update params based on database type
        switch (selectedDatabaseType) {
          case DatabaseType.SQLite: {
            updateParams.dbPath = databaseConfig.path as string;
            break;
          }
          case DatabaseType.PostgreSQL:
          case DatabaseType.Supabase:
          case DatabaseType.Neon:
          case DatabaseType.CockroachDB:
          case DatabaseType.MySQL:
          case DatabaseType.MariaDB:
          case DatabaseType.PlanetScale: {
            // Use effectiveType for backend (variants use their base provider)
            updateParams.databaseType = effectiveType as "PostgreSQL" | "MySQL";
            updateParams.host = databaseConfig.host as string;
            updateParams.port = databaseConfig.port as number;
            updateParams.database = databaseConfig.database as string;
            updateParams.username = databaseConfig.username as string;
            // Only include password if provided (user entered a new one)
            if (
              databaseConfig.password &&
              String(databaseConfig.password).trim() !== ""
            ) {
              updateParams.password = String(databaseConfig.password);
            }
            updateParams.useSsl = databaseConfig.use_ssl as boolean | undefined;
            updateParams.sshTunnel = useSshTunnel ? sshConfig : undefined;
            break;
          }
          case DatabaseType.MongoDB: {
            // MongoDB requires separate handling - not yet supported in edit mode
            throw new Error(
              "MongoDB connection editing is not yet supported. Please create a new workspace."
            );
          }
          default:
            throw new Error(
              `Unsupported database type: ${selectedDatabaseType}`
            );
        }

        await updateWorkspaceConnection(updateParams);

        // Save connection details to Tauri store
        if (
          selectedDatabaseType === DatabaseType.PostgreSQL ||
          selectedDatabaseType === DatabaseType.Supabase ||
          selectedDatabaseType === DatabaseType.Neon ||
          selectedDatabaseType === DatabaseType.CockroachDB ||
          selectedDatabaseType === DatabaseType.MySQL ||
          selectedDatabaseType === DatabaseType.MariaDB ||
          selectedDatabaseType === DatabaseType.PlanetScale
        ) {
          try {
            await invoke("save_connection_details_command", {
              workspaceId: workspace.id,
              databaseType: effectiveType,
              host: databaseConfig.host ?? null,
              port: databaseConfig.port ?? null,
              database: databaseConfig.database ?? null,
              username: databaseConfig.username ?? null,
              sshEnabled: useSshTunnel || null,
              sshHost: sshConfig?.host ?? null,
              sshPort: sshConfig?.port ?? null,
              sshUsername: sshConfig?.username ?? null,
            });
          } catch (error) {
            console.error("Failed to save connection details:", error);
          }
        }
      } else {
        // CREATE MODE: Create new workspace
        let workspaceId: string;

        // Resolve baseType for PostgreSQL-compatible databases
        const effectiveType = metadata.baseType || selectedDatabaseType;

        switch (selectedDatabaseType) {
          case DatabaseType.SQLite: {
            workspaceId = await createWorkspace({
              name: workspaceName,
              databaseType: "SQLite",
              dbPath: databaseConfig.path as string,
            });
            break;
          }
          case DatabaseType.PostgreSQL:
          case DatabaseType.Supabase:
          case DatabaseType.Neon:
          case DatabaseType.CockroachDB:
          case DatabaseType.MySQL:
          case DatabaseType.MariaDB:
          case DatabaseType.PlanetScale: {
            // Use effectiveType for backend (variants use their base provider)
            workspaceId = await createWorkspace({
              name: workspaceName,
              databaseType: effectiveType as "PostgreSQL" | "MySQL",
              host: databaseConfig.host as string,
              port: databaseConfig.port as number,
              database: databaseConfig.database as string,
              username: databaseConfig.username as string,
              password: databaseConfig.password as string | undefined,
              useSsl: databaseConfig.use_ssl as boolean | undefined,
              sshTunnel: useSshTunnel ? sshConfig : undefined,
            });

            // Save connection details to Tauri store
            try {
              await invoke("save_connection_details_command", {
                workspaceId,
                databaseType: effectiveType,
                host: databaseConfig.host ?? null,
                port: databaseConfig.port ?? null,
                database: databaseConfig.database ?? null,
                username: databaseConfig.username ?? null,
                sshEnabled: useSshTunnel || null,
                sshHost: sshConfig?.host ?? null,
                sshPort: sshConfig?.port ?? null,
                sshUsername: sshConfig?.username ?? null,
              });
            } catch (error) {
              console.error("Failed to save connection details:", error);
            }
            break;
          }
          case DatabaseType.MongoDB: {
            workspaceId = await createWorkspace({
              name: workspaceName,
              databaseType: "MongoDB",
              host: databaseConfig.host as string,
              port: databaseConfig.port as number,
              database: databaseConfig.database as string,
              username: databaseConfig.username as string | undefined,
              password: databaseConfig.password as string | undefined,
              authDatabase: databaseConfig.auth_database as string | undefined,
              useTls: databaseConfig.use_tls as boolean | undefined,
              sshTunnel: useSshTunnel ? sshConfig : undefined,
            });

            // Save connection details to Tauri store
            try {
              await invoke("save_connection_details_command", {
                workspaceId,
                databaseType: "MongoDB",
                host: databaseConfig.host ?? null,
                port: databaseConfig.port ?? null,
                database: databaseConfig.database ?? null,
                username: databaseConfig.username ?? null,
                sshEnabled: useSshTunnel || null,
                sshHost: sshConfig?.host ?? null,
                sshPort: sshConfig?.port ?? null,
                sshUsername: sshConfig?.username ?? null,
              });
            } catch (error) {
              console.error("Failed to save connection details:", error);
            }
            break;
          }
          default:
            throw new Error(
              `Unsupported database type: ${selectedDatabaseType}`
            );
        }
      }

      // Reset form
      setWorkspaceName("");
      setDatabaseConfig({});
      setUseSshTunnel(false);
      setSshConfig(undefined);
      setTestResult(null);
      setErrors({});
      onOpenChange(false);
    } catch (error) {
      console.error(
        `Failed to ${isEditMode ? "update" : "create"} workspace:`,
        error
      );
      setTestResult({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : `Failed to ${isEditMode ? "update" : "create"} workspace`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    // Reset form state when closing
    setWorkspaceName("");
    setDatabaseConfig({});
    setUseSshTunnel(false);
    setSshConfig(undefined);
    setTestResult(null);
    setErrors({});
    setActiveTab("connection");
    setInputMode("fields");
    onOpenChange(false);
  };

  const metadata = DATABASE_REGISTRY[selectedDatabaseType];
  const supportsSsh = metadata.capabilities.supportsSsh;
  const hasMultipleConnectionMethods =
    metadata.supportedConnectionMethods.length > 1;

  // Dynamic dialog width based on content complexity
  const getDialogWidth = () => {
    const hasSsh = supportsSsh && selectedConnectionMethod === CMT.SshTunnel;
    if (hasSsh) return "max-w-[580px]";
    if (metadata.connectionMode === "network") return "max-w-[520px]";
    return "max-w-[440px]"; // SQLite/local
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className={cn(
          "w-[95vw] max-h-[85vh] overflow-y-auto p-5",
          getDialogWidth()
        )}
      >
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-base">
            {isEditMode ? "Edit Connection" : "New Database Connection"}
          </DialogTitle>
        </DialogHeader>

        <form className="space-y-4" onSubmit={handleSubmit}>
          {/* Section 1: Database Type Selector */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Database Type</Label>
            <DatabaseSelector
              selectedType={selectedDatabaseType}
              onTypeChange={handleDatabaseTypeChange}
              disabled={isSubmitting || isEditMode}
              showComingSoon={true}
            />
          </div>

          {/* Section 2: Workspace Name */}
          <div className="space-y-2">
            <Label htmlFor="workspace-name">Workspace Name</Label>
            <Input
              id="workspace-name"
              placeholder="My Database"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              aria-invalid={!!errors.name}
              aria-describedby={
                errors.name ? "workspace-name-error" : undefined
              }
            />
            {errors.name && (
              <p id="workspace-name-error" className="text-sm text-destructive">
                {errors.name}
              </p>
            )}
          </div>

          {/* Section 3: Connection Method Selector (if multiple methods available) */}
          {hasMultipleConnectionMethods && (
            <ConnectionMethodSelector
              databaseType={selectedDatabaseType}
              selectedMethod={selectedConnectionMethod}
              onMethodChange={handleConnectionMethodChange}
              disabled={isSubmitting}
            />
          )}

          {/* Section 4: Connection Details - Tabbed or Direct */}
          {supportsSsh && selectedConnectionMethod === CMT.SshTunnel ? (
            /* Tabbed layout for SSH tunnel connections */
            <Tabs
              value={activeTab}
              onValueChange={(value) =>
                setActiveTab(value as "connection" | "ssh")
              }
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="connection">
                  <Database className="mr-2 h-4 w-4" />
                  Connection
                </TabsTrigger>
                <TabsTrigger value="ssh">
                  <Shield className="mr-2 h-4 w-4" />
                  SSH Tunnel
                  {sshConfig?.host && (
                    <span className="ml-2 h-2 w-2 rounded-full bg-green-500" />
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="connection" className="mt-4">
                <div className="rounded-lg border border-border bg-card p-4">
                  <DynamicDatabaseForm
                    databaseType={selectedDatabaseType}
                    config={databaseConfig}
                    onChange={
                      supportsConnectionString(selectedDatabaseType)
                        ? handleConfigChange
                        : setDatabaseConfig
                    }
                    errors={errors}
                    defaultInputMode={inputMode}
                    onInputModeChange={handleInputModeChange}
                    customFieldRenderers={{
                      path: ({ value, onChange }) => (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <Input
                                id="path"
                                placeholder="/path/to/database.db"
                                value={String(value || "")}
                                onChange={(e) => onChange(e.target.value)}
                                aria-invalid={!!errors.path}
                                aria-describedby={
                                  errors.path ? "path-error" : undefined
                                }
                                className={
                                  errors.path ? "border-destructive" : ""
                                }
                              />
                            </div>
                            <Button
                              disabled={isSubmitting}
                              size="default"
                              type="button"
                              variant="outline"
                              onClick={() => setIsFileBrowserOpen(true)}
                            >
                              Browse
                            </Button>
                          </div>
                          {errors.path && (
                            <p
                              id="path-error"
                              className="text-sm text-destructive"
                            >
                              {errors.path}
                            </p>
                          )}
                        </div>
                      ),
                      supabase_mode: ({ value }) => (
                        <div className="space-y-2">
                          <select
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            id="supabase_mode"
                            value={String(value || "direct")}
                            onChange={(e) =>
                              handleSupabaseModeChange(e.target.value)
                            }
                          >
                            <option value="direct">Direct (Port 5432)</option>
                            <option value="pooler-session">
                              Pooler Session (Port 6543)
                            </option>
                            <option value="pooler-transaction">
                              Pooler Transaction (Port 5433)
                            </option>
                          </select>
                          <p className="text-xs text-muted-foreground">
                            Direct for migrations, Pooler Session for apps,
                            Transaction for serverless
                          </p>
                        </div>
                      ),
                    }}
                  />
                </div>
              </TabsContent>

              <TabsContent value="ssh" className="mt-4">
                <div className="rounded-lg border border-border bg-card p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Shield className="h-4 w-4 text-blue-500" />
                    <span className="text-sm font-semibold">
                      SSH Tunnel Configuration
                    </span>
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                      Required
                    </span>
                  </div>
                  <SshTunnelConfig
                    enabled={true}
                    config={sshConfig}
                    onChange={(config) => {
                      setUseSshTunnel(!!config);
                      setSshConfig(config);
                    }}
                    onTestConnection={handleTestSshConnection}
                  />
                </div>
              </TabsContent>
            </Tabs>
          ) : (
            /* Direct layout for non-SSH connections */
            <div className="rounded-lg border border-border bg-card p-4">
              <DynamicDatabaseForm
                databaseType={selectedDatabaseType}
                config={databaseConfig}
                onChange={
                  supportsConnectionString(selectedDatabaseType)
                    ? handleConfigChange
                    : setDatabaseConfig
                }
                errors={errors}
                defaultInputMode={inputMode}
                onInputModeChange={handleInputModeChange}
                customFieldRenderers={{
                  path: ({ value, onChange }) => (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Input
                            id="path"
                            placeholder="/path/to/database.db"
                            value={String(value || "")}
                            onChange={(e) => onChange(e.target.value)}
                            aria-invalid={!!errors.path}
                            aria-describedby={
                              errors.path ? "path-error" : undefined
                            }
                            className={errors.path ? "border-destructive" : ""}
                          />
                        </div>
                        <Button
                          disabled={isSubmitting}
                          size="default"
                          type="button"
                          variant="outline"
                          onClick={() => setIsFileBrowserOpen(true)}
                        >
                          Browse
                        </Button>
                      </div>
                      {errors.path && (
                        <p id="path-error" className="text-sm text-destructive">
                          {errors.path}
                        </p>
                      )}
                    </div>
                  ),
                  supabase_mode: ({ value }) => (
                    <div className="space-y-2">
                      <select
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        id="supabase_mode"
                        value={String(value || "direct")}
                        onChange={(e) =>
                          handleSupabaseModeChange(e.target.value)
                        }
                      >
                        <option value="direct">Direct (Port 5432)</option>
                        <option value="pooler-session">
                          Pooler Session (Port 6543)
                        </option>
                        <option value="pooler-transaction">
                          Pooler Transaction (Port 5433)
                        </option>
                      </select>
                      <p className="text-xs text-muted-foreground">
                        Direct for migrations, Pooler Session for apps,
                        Transaction for serverless
                      </p>
                    </div>
                  ),
                }}
              />
            </div>
          )}

          {/* Section 6: Test Connection (distinct action zone) */}
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestConnection}
                disabled={isTestingConnection || isSubmitting}
              >
                {isTestingConnection && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Test Connection
              </Button>
              {isTestingConnection && (
                <span className="sr-only" aria-live="assertive">
                  Testing connection, please wait...
                </span>
              )}
              {testResult && (
                <div
                  role="status"
                  aria-live="polite"
                  className={cn(
                    "flex items-center gap-2 text-sm",
                    testResult.success
                      ? "text-green-600 dark:text-green-500"
                      : "text-destructive"
                  )}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span className="line-clamp-2">{testResult.message}</span>
                </div>
              )}
            </div>
          </div>

          {/* Footer: Submit/Cancel only */}
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEditMode ? "Save" : "Connect"}
            </Button>
          </DialogFooter>
        </form>

        {/* File Browser Dialog for SQLite */}
        <FileBrowserDialog
          description="Browse to select a SQLite database file (.db, .sqlite, .sqlite3)"
          extensions={["db", "sqlite", "sqlite3"]}
          open={isFileBrowserOpen}
          title="Select SQLite Database"
          onOpenChange={setIsFileBrowserOpen}
          onSelect={(path) => {
            setDatabaseConfig({ ...databaseConfig, path });
            setIsFileBrowserOpen(false);
            // Clear any path error when a file is selected
            if (errors.path) {
              const { path: _, ...rest } = errors;
              setErrors(rest);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
