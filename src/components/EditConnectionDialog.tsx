import { zodResolver } from "@hookform/resolvers/zod";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import type { SshConfig, Workspace } from "@/types/workspace";

import { SQLiteFilePicker } from "@/components/SQLiteFilePicker";
import { SshTunnelConfig } from "@/components/SshTunnelConfig";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Shield,
} from "@/lib/icons";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

type DatabaseType = "SQLite" | "PostgreSQL" | "MySQL";

// Unified schema that works with react-hook-form
const connectionSchema = z
  .object({
    name: z.string().min(1, "Workspace name is required"),
    databaseType: z.enum(["SQLite", "PostgreSQL", "MySQL"]),
    // SQLite fields
    dbPath: z.string().optional(),
    // Network database fields
    host: z.string().optional(),
    port: z.number().optional(),
    database: z.string().optional(),
    username: z.string().optional(),
    password: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.databaseType === "SQLite") {
      if (!data.dbPath || data.dbPath.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Database path is required",
          path: ["dbPath"],
        });
      }
    } else {
      if (!data.host || data.host.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Host is required",
          path: ["host"],
        });
      }
      if (!data.database || data.database.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Database name is required",
          path: ["database"],
        });
      }
      if (!data.username || data.username.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Username is required",
          path: ["username"],
        });
      }
    }
  });

type ConnectionFormData = z.infer<typeof connectionSchema>;

interface EditConnectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: Workspace;
}

export function EditConnectionDialog({
  open,
  onOpenChange,
  workspace,
}: EditConnectionDialogProps) {
  const { updateWorkspaceConnection, testConnection, testSshConnection } =
    useWorkspaceStore();
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [useSshTunnel, setUseSshTunnel] = useState(false);
  const [sshConfig, setSshConfig] = useState<SshConfig | undefined>();
  const [showPassword, setShowPassword] = useState(false);
  const [activeConfigTab, setActiveConfigTab] = useState<"connection" | "ssh">(
    "connection"
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setValue,
    watch,
    reset,
  } = useForm<ConnectionFormData>({
    resolver: zodResolver(connectionSchema),
    defaultValues: {
      name: "",
      databaseType: "SQLite",
      dbPath: "",
      host: "",
      port: 5432,
      database: "",
      username: "",
      password: "",
    },
  });

  const watchedDatabaseType = watch("databaseType");
  const watchedDbPath = watch("dbPath");
  const watchedHost = watch("host");
  const watchedDatabase = watch("database");
  const watchedUsername = watch("username");

  // Initialize form with workspace data when dialog opens
  useEffect(() => {
    async function loadConnectionDetails() {
      if (!open || !workspace) return;

      const connectionConfig = workspace.connection_config;

      // First, load connection details from Tauri store (has SSH config but not passwords)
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
        connectionConfig.PostgreSQL?.ssh_tunnel ||
        connectionConfig.MySQL?.ssh_tunnel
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

      // Prepare form values based on database type
      const formValues: Partial<ConnectionFormData> = {
        name: workspace.name,
        databaseType: workspace.database_type as DatabaseType,
        password: "", // Password is never pre-populated for security
      };

      if (connectionConfig.SQLite) {
        formValues.dbPath = connectionConfig.SQLite.path;
        setUseSshTunnel(false);
      } else if (connectionConfig.PostgreSQL) {
        const pg = connectionConfig.PostgreSQL;
        formValues.host = pg.host;
        formValues.port = pg.port;
        formValues.database = pg.database;
        formValues.username = pg.username;

        // Use SSH tunnel from connection config, or fall back to store details
        if (pg.ssh_tunnel) {
          setUseSshTunnel(true);
          setSshConfig(pg.ssh_tunnel);
        } else if (storeDetails?.sshEnabled && sshCredentialsExist) {
          // Construct SSH config from store details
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
      } else if (connectionConfig.MySQL) {
        const mysql = connectionConfig.MySQL;
        formValues.host = mysql.host;
        formValues.port = mysql.port;
        formValues.database = mysql.database;
        formValues.username = mysql.username;

        // Use SSH tunnel from connection config, or fall back to store details
        if (mysql.ssh_tunnel) {
          setUseSshTunnel(true);
          setSshConfig(mysql.ssh_tunnel);
        } else if (storeDetails?.sshEnabled && sshCredentialsExist) {
          // Construct SSH config from store details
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

      // Reset form with all values at once to ensure proper initialization
      reset(formValues);
      setTestResult(null);
    }

    loadConnectionDetails();
  }, [open, workspace, reset]);

  const getDefaultPort = (dbType: DatabaseType): number => {
    switch (dbType) {
      case "PostgreSQL":
        return 5432;
      case "MySQL":
        return 3306;
      default:
        return 5432;
    }
  };

  const handleDatabaseTypeChange = (newType: DatabaseType) => {
    setValue("databaseType", newType);
    setValue("port", getDefaultPort(newType));
    setUseSshTunnel(false);
    setSshConfig(undefined);
    setTestResult(null);
    setActiveConfigTab("connection");
  };

  const handleTestConnection = async () => {
    if (watchedDatabaseType === "SQLite") {
      if (!watchedDbPath) {
        setTestResult({
          success: false,
          message: "Please enter a database path first",
        });
        return;
      }

      setIsTestingConnection(true);
      setTestResult(null);

      try {
        const result = await testConnection({
          databaseType: "SQLite",
          dbPath: watchedDbPath,
        });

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
    } else {
      const port = watch("port") ?? getDefaultPort(watchedDatabaseType);
      if (!watchedHost || !watchedDatabase || !watchedUsername) {
        setTestResult({
          success: false,
          message: "Please fill in all required connection fields",
        });
        return;
      }

      setIsTestingConnection(true);
      setTestResult(null);

      try {
        const formValues = {
          databaseType: watchedDatabaseType,
          host: watchedHost,
          port,
          database: watchedDatabase,
          username: watchedUsername,
          password: watch("password"),
          sshTunnel: useSshTunnel ? sshConfig : undefined,
        };

        const result = await testConnection(formValues);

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

  const onSubmit = async (data: ConnectionFormData) => {
    try {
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
        sshTunnel?: SshConfig;
      } = {
        workspaceId: workspace.id,
      };

      // Only include name if changed
      if (data.name !== workspace.name) {
        updateParams.name = data.name;
      }

      if (data.databaseType === "SQLite") {
        updateParams.dbPath = data.dbPath ?? "";
      } else {
        // Type guard: we know databaseType is PostgreSQL or MySQL here
        if (
          data.databaseType === "PostgreSQL" ||
          data.databaseType === "MySQL"
        ) {
          updateParams.databaseType = data.databaseType;
        }
        updateParams.host = data.host ?? "";
        updateParams.port = data.port ?? getDefaultPort(data.databaseType);
        updateParams.database = data.database ?? "";
        updateParams.username = data.username ?? "";
        // Only include password if provided (user entered a new one)
        if (data.password && data.password.trim() !== "") {
          updateParams.password = data.password;
        }
        updateParams.sshTunnel = useSshTunnel ? sshConfig : undefined;
      }

      await updateWorkspaceConnection(updateParams);

      // Save connection details to Tauri store
      try {
        await invoke("save_connection_details_command", {
          workspaceId: workspace.id,
          databaseType: data.databaseType,
          host: data.host ?? null,
          port: data.port ?? null,
          database: data.database ?? null,
          username: data.username ?? null,
          sshEnabled: useSshTunnel || null,
          sshHost: sshConfig?.host ?? null,
          sshPort: sshConfig?.port ?? null,
          sshUsername: sshConfig?.username ?? null,
        });
      } catch (error) {
        console.error("Failed to save connection details:", error);
        // Don't fail the update if store save fails
      }

      reset();
      setTestResult(null);
      setUseSshTunnel(false);
      setSshConfig(undefined);
      onOpenChange(false);
    } catch (error) {
      console.error("Failed to update workspace:", error);
      setTestResult({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update workspace",
      });
    }
  };

  const handleClose = () => {
    reset();
    setTestResult(null);
    setUseSshTunnel(false);
    setSshConfig(undefined);
    setActiveConfigTab("connection");
    onOpenChange(false);
  };

  // Dynamic dialog width based on content complexity
  const getDialogWidth = () => {
    if (useSshTunnel) return "max-w-[580px]";
    if (watchedDatabaseType !== "SQLite") return "max-w-[520px]";
    return "max-w-[440px]";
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
            Edit Connection Settings
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Update the connection settings for "{workspace.name}".
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          {/* Workspace Name */}
          <div className="space-y-2">
            <Label htmlFor="name">Workspace Name</Label>
            <Input
              id="name"
              placeholder="My Database"
              {...register("name")}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "name-error" : undefined}
            />
            {errors.name && (
              <p id="name-error" className="text-sm text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>

          {/* Hidden input for databaseType to maintain form state */}
          <input type="hidden" {...register("databaseType")} />

          <Tabs
            defaultValue="SQLite"
            value={watchedDatabaseType}
            onValueChange={(value) =>
              handleDatabaseTypeChange(value as DatabaseType)
            }
          >
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="SQLite">SQLite</TabsTrigger>
              <TabsTrigger value="PostgreSQL">PostgreSQL</TabsTrigger>
              <TabsTrigger value="MySQL">MySQL</TabsTrigger>
            </TabsList>

            {/* SQLite tab */}
            <TabsContent value="SQLite" className="space-y-4">
              <div className="rounded-lg border border-border bg-card p-4">
                <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <Database className="h-4 w-4 text-muted-foreground" />
                  Connection Details
                </h4>
                <div className="space-y-2">
                  <Label htmlFor="dbPath">Database File</Label>
                  <SQLiteFilePicker
                    error={errors.dbPath?.message}
                    value={watchedDbPath ?? ""}
                    onChange={(value) => setValue("dbPath", value)}
                  />
                </div>
              </div>
            </TabsContent>

            {/* PostgreSQL tab */}
            <TabsContent value="PostgreSQL" className="space-y-4">
              {/* SSH Toggle */}
              <div className="flex items-center gap-2">
                <input
                  checked={useSshTunnel}
                  className="h-4 w-4"
                  id="use-ssh-pg"
                  type="checkbox"
                  onChange={(e) => {
                    setUseSshTunnel(e.target.checked);
                    if (e.target.checked) {
                      setActiveConfigTab("connection");
                    }
                  }}
                />
                <Label className="cursor-pointer" htmlFor="use-ssh-pg">
                  Connect via SSH tunnel
                </Label>
              </div>

              {useSshTunnel ? (
                /* Tabbed layout for SSH tunnel connections */
                <Tabs
                  value={activeConfigTab}
                  onValueChange={(value) =>
                    setActiveConfigTab(value as "connection" | "ssh")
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
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="host">Host</Label>
                            <Input
                              id="host"
                              placeholder="localhost"
                              {...register("host")}
                              aria-invalid={!!errors.host}
                              aria-describedby={
                                errors.host ? "host-error" : undefined
                              }
                            />
                            {errors.host && (
                              <p
                                id="host-error"
                                className="text-sm text-destructive"
                              >
                                {errors.host.message}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="port">Port</Label>
                            <Input
                              id="port"
                              placeholder={getDefaultPort(
                                "PostgreSQL"
                              ).toString()}
                              type="number"
                              {...register("port", { valueAsNumber: true })}
                            />
                            <p className="text-xs text-muted-foreground">
                              Default: {getDefaultPort("PostgreSQL")}
                            </p>
                            {errors.port && (
                              <p className="text-sm text-destructive">
                                {errors.port.message}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="database">Database Name</Label>
                          <Input
                            id="database"
                            placeholder="testdb"
                            {...register("database")}
                            aria-invalid={!!errors.database}
                            aria-describedby={
                              errors.database ? "database-error" : undefined
                            }
                          />
                          {errors.database && (
                            <p
                              id="database-error"
                              className="text-sm text-destructive"
                            >
                              {errors.database.message}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="username">Username</Label>
                            <Input
                              id="username"
                              placeholder="db_user"
                              {...register("username")}
                              aria-invalid={!!errors.username}
                              aria-describedby={
                                errors.username ? "username-error" : undefined
                              }
                            />
                            {errors.username && (
                              <p
                                id="username-error"
                                className="text-sm text-destructive"
                              >
                                {errors.username.message}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="password">
                              New Password (optional)
                            </Label>
                            <div className="relative">
                              <Input
                                id="password"
                                placeholder="Leave empty to keep current"
                                type={showPassword ? "text" : "password"}
                                {...register("password")}
                                className="pr-10"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                                onClick={() => setShowPassword(!showPassword)}
                                tabIndex={-1}
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                                ) : (
                                  <Eye className="h-4 w-4 text-muted-foreground" />
                                )}
                              </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Leave empty to keep current password
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="ssh" className="mt-4">
                    <div className="rounded-lg border border-border bg-card p-4">
                      <div className="mb-3 flex items-center gap-2">
                        <Shield className="h-4 w-4 text-blue-500" />
                        <span className="text-sm font-semibold">
                          SSH Tunnel Configuration
                        </span>
                      </div>
                      <SshTunnelConfig
                        config={sshConfig}
                        enabled={useSshTunnel}
                        onChange={setSshConfig}
                        onTestConnection={handleTestSshConnection}
                      />
                    </div>
                  </TabsContent>
                </Tabs>
              ) : (
                /* Direct connection layout */
                <div className="rounded-lg border border-border bg-card p-4">
                  <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                    <Database className="h-4 w-4 text-muted-foreground" />
                    Connection Details
                  </h4>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="host">Host</Label>
                        <Input
                          id="host"
                          placeholder="localhost"
                          {...register("host")}
                          aria-invalid={!!errors.host}
                          aria-describedby={
                            errors.host ? "host-error" : undefined
                          }
                        />
                        {errors.host && (
                          <p
                            id="host-error"
                            className="text-sm text-destructive"
                          >
                            {errors.host.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="port">Port</Label>
                        <Input
                          id="port"
                          placeholder={getDefaultPort("PostgreSQL").toString()}
                          type="number"
                          {...register("port", { valueAsNumber: true })}
                        />
                        <p className="text-xs text-muted-foreground">
                          Default: {getDefaultPort("PostgreSQL")}
                        </p>
                        {errors.port && (
                          <p className="text-sm text-destructive">
                            {errors.port.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="database">Database Name</Label>
                      <Input
                        id="database"
                        placeholder="testdb"
                        {...register("database")}
                        aria-invalid={!!errors.database}
                        aria-describedby={
                          errors.database ? "database-error" : undefined
                        }
                      />
                      {errors.database && (
                        <p
                          id="database-error"
                          className="text-sm text-destructive"
                        >
                          {errors.database.message}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="username">Username</Label>
                        <Input
                          id="username"
                          placeholder="db_user"
                          {...register("username")}
                          aria-invalid={!!errors.username}
                          aria-describedby={
                            errors.username ? "username-error" : undefined
                          }
                        />
                        {errors.username && (
                          <p
                            id="username-error"
                            className="text-sm text-destructive"
                          >
                            {errors.username.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="password">
                          New Password (optional)
                        </Label>
                        <div className="relative">
                          <Input
                            id="password"
                            placeholder="Leave empty to keep current"
                            type={showPassword ? "text" : "password"}
                            {...register("password")}
                            className="pr-10"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                            onClick={() => setShowPassword(!showPassword)}
                            tabIndex={-1}
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <Eye className="h-4 w-4 text-muted-foreground" />
                            )}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Leave empty to keep current password
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </TabsContent>

            {/* MySQL tab */}
            <TabsContent value="MySQL" className="space-y-4">
              {/* SSH Toggle */}
              <div className="flex items-center gap-2">
                <input
                  checked={useSshTunnel}
                  className="h-4 w-4"
                  id="use-ssh-mysql"
                  type="checkbox"
                  onChange={(e) => {
                    setUseSshTunnel(e.target.checked);
                    if (e.target.checked) {
                      setActiveConfigTab("connection");
                    }
                  }}
                />
                <Label className="cursor-pointer" htmlFor="use-ssh-mysql">
                  Connect via SSH tunnel
                </Label>
              </div>

              {useSshTunnel ? (
                /* Tabbed layout for SSH tunnel connections */
                <Tabs
                  value={activeConfigTab}
                  onValueChange={(value) =>
                    setActiveConfigTab(value as "connection" | "ssh")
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
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="host">Host</Label>
                            <Input
                              id="host"
                              placeholder="localhost"
                              {...register("host")}
                              aria-invalid={!!errors.host}
                              aria-describedby={
                                errors.host ? "host-error-mysql" : undefined
                              }
                            />
                            {errors.host && (
                              <p
                                id="host-error-mysql"
                                className="text-sm text-destructive"
                              >
                                {errors.host.message}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="port">Port</Label>
                            <Input
                              id="port"
                              placeholder={getDefaultPort("MySQL").toString()}
                              type="number"
                              {...register("port", { valueAsNumber: true })}
                            />
                            <p className="text-xs text-muted-foreground">
                              Default: {getDefaultPort("MySQL")}
                            </p>
                            {errors.port && (
                              <p className="text-sm text-destructive">
                                {errors.port.message}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="database">Database Name</Label>
                          <Input
                            id="database"
                            placeholder="testdb"
                            {...register("database")}
                            aria-invalid={!!errors.database}
                            aria-describedby={
                              errors.database
                                ? "database-error-mysql"
                                : undefined
                            }
                          />
                          {errors.database && (
                            <p
                              id="database-error-mysql"
                              className="text-sm text-destructive"
                            >
                              {errors.database.message}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="username">Username</Label>
                            <Input
                              id="username"
                              placeholder="db_user"
                              {...register("username")}
                              aria-invalid={!!errors.username}
                              aria-describedby={
                                errors.username
                                  ? "username-error-mysql"
                                  : undefined
                              }
                            />
                            {errors.username && (
                              <p
                                id="username-error-mysql"
                                className="text-sm text-destructive"
                              >
                                {errors.username.message}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="password">
                              New Password (optional)
                            </Label>
                            <div className="relative">
                              <Input
                                id="password"
                                placeholder="Leave empty to keep current"
                                type={showPassword ? "text" : "password"}
                                {...register("password")}
                                className="pr-10"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                                onClick={() => setShowPassword(!showPassword)}
                                tabIndex={-1}
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                                ) : (
                                  <Eye className="h-4 w-4 text-muted-foreground" />
                                )}
                              </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Leave empty to keep current password
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="ssh" className="mt-4">
                    <div className="rounded-lg border border-border bg-card p-4">
                      <div className="mb-3 flex items-center gap-2">
                        <Shield className="h-4 w-4 text-blue-500" />
                        <span className="text-sm font-semibold">
                          SSH Tunnel Configuration
                        </span>
                      </div>
                      <SshTunnelConfig
                        config={sshConfig}
                        enabled={useSshTunnel}
                        onChange={setSshConfig}
                        onTestConnection={handleTestSshConnection}
                      />
                    </div>
                  </TabsContent>
                </Tabs>
              ) : (
                /* Direct connection layout */
                <div className="rounded-lg border border-border bg-card p-4">
                  <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                    <Database className="h-4 w-4 text-muted-foreground" />
                    Connection Details
                  </h4>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="host">Host</Label>
                        <Input
                          id="host"
                          placeholder="localhost"
                          {...register("host")}
                          aria-invalid={!!errors.host}
                          aria-describedby={
                            errors.host ? "host-error-mysql" : undefined
                          }
                        />
                        {errors.host && (
                          <p
                            id="host-error-mysql"
                            className="text-sm text-destructive"
                          >
                            {errors.host.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="port">Port</Label>
                        <Input
                          id="port"
                          placeholder={getDefaultPort("MySQL").toString()}
                          type="number"
                          {...register("port", { valueAsNumber: true })}
                        />
                        <p className="text-xs text-muted-foreground">
                          Default: {getDefaultPort("MySQL")}
                        </p>
                        {errors.port && (
                          <p className="text-sm text-destructive">
                            {errors.port.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="database">Database Name</Label>
                      <Input
                        id="database"
                        placeholder="testdb"
                        {...register("database")}
                        aria-invalid={!!errors.database}
                        aria-describedby={
                          errors.database ? "database-error-mysql" : undefined
                        }
                      />
                      {errors.database && (
                        <p
                          id="database-error-mysql"
                          className="text-sm text-destructive"
                        >
                          {errors.database.message}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="username">Username</Label>
                        <Input
                          id="username"
                          placeholder="db_user"
                          {...register("username")}
                          aria-invalid={!!errors.username}
                          aria-describedby={
                            errors.username ? "username-error-mysql" : undefined
                          }
                        />
                        {errors.username && (
                          <p
                            id="username-error-mysql"
                            className="text-sm text-destructive"
                          >
                            {errors.username.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="password">
                          New Password (optional)
                        </Label>
                        <div className="relative">
                          <Input
                            id="password"
                            placeholder="Leave empty to keep current"
                            type={showPassword ? "text" : "password"}
                            {...register("password")}
                            className="pr-10"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                            onClick={() => setShowPassword(!showPassword)}
                            tabIndex={-1}
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <Eye className="h-4 w-4 text-muted-foreground" />
                            )}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Leave empty to keep current password
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </TabsContent>
          </Tabs>

          {/* Test Connection (distinct action zone) */}
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3">
            <div className="flex items-center gap-3">
              <Button
                disabled={
                  isTestingConnection ||
                  (watchedDatabaseType === "SQLite" && !watchedDbPath) ||
                  ((watchedDatabaseType === "PostgreSQL" ||
                    watchedDatabaseType === "MySQL") &&
                    (!watchedHost || !watchedDatabase || !watchedUsername))
                }
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestConnection}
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

          {/* Footer */}
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button disabled={isSubmitting} type="submit">
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
