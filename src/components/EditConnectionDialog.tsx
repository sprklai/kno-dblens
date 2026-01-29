import { zodResolver } from "@hookform/resolvers/zod";
import { invoke } from "@tauri-apps/api/core";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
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
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Connection Settings</DialogTitle>
          <DialogDescription>
            Update the connection settings for "{workspace.name}".
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="name">Workspace Name</Label>
            <Input id="name" placeholder="My Database" {...register("name")} />
            {errors.name && (
              <p className="text-sm text-destructive">{errors.name.message}</p>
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
              <div className="space-y-2">
                <Label htmlFor="dbPath">Database File</Label>
                <SQLiteFilePicker
                  error={errors.dbPath?.message}
                  value={watchedDbPath ?? ""}
                  onChange={(value) => setValue("dbPath", value)}
                />
              </div>
            </TabsContent>

            {/* PostgreSQL tab */}
            <TabsContent value="PostgreSQL" className="space-y-4">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="host">Host</Label>
                    <Input
                      id="host"
                      placeholder="localhost"
                      {...register("host")}
                    />
                    {errors.host && (
                      <p className="text-sm text-destructive">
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
                      Default: {getDefaultPort("PostgreSQL")} (use 5433 for
                      Docker test)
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
                  />
                  {errors.database && (
                    <p className="text-sm text-destructive">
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
                    />
                    {errors.username && (
                      <p className="text-sm text-destructive">
                        {errors.username.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">New Password (optional)</Label>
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

              {/* SSH Tunnel Configuration */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    checked={useSshTunnel}
                    className="h-4 w-4"
                    id="use-ssh-pg"
                    type="checkbox"
                    onChange={(e) => setUseSshTunnel(e.target.checked)}
                  />
                  <Label className="cursor-pointer" htmlFor="use-ssh-pg">
                    Connect via SSH tunnel
                  </Label>
                </div>

                {useSshTunnel && (
                  <SshTunnelConfig
                    config={sshConfig}
                    enabled={useSshTunnel}
                    onChange={setSshConfig}
                    onTestConnection={handleTestSshConnection}
                  />
                )}
              </div>
            </TabsContent>

            {/* MySQL tab */}
            <TabsContent value="MySQL" className="space-y-4">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="host">Host</Label>
                    <Input
                      id="host"
                      placeholder="localhost"
                      {...register("host")}
                    />
                    {errors.host && (
                      <p className="text-sm text-destructive">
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
                      Default: {getDefaultPort("MySQL")} (use 3307 for Docker
                      test)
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
                  />
                  {errors.database && (
                    <p className="text-sm text-destructive">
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
                    />
                    {errors.username && (
                      <p className="text-sm text-destructive">
                        {errors.username.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">New Password (optional)</Label>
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

              {/* SSH Tunnel Configuration */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    checked={useSshTunnel}
                    className="h-4 w-4"
                    id="use-ssh-mysql"
                    type="checkbox"
                    onChange={(e) => setUseSshTunnel(e.target.checked)}
                  />
                  <Label className="cursor-pointer" htmlFor="use-ssh-mysql">
                    Connect via SSH tunnel
                  </Label>
                </div>

                {useSshTunnel && (
                  <SshTunnelConfig
                    config={sshConfig}
                    enabled={useSshTunnel}
                    onChange={setSshConfig}
                    onTestConnection={handleTestSshConnection}
                  />
                )}
              </div>
            </TabsContent>
          </Tabs>

          {/* Test Connection Button */}
          <div className="flex items-center gap-2">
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
              onClick={handleTestConnection}
            >
              {isTestingConnection && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Test Connection
            </Button>

            {testResult && (
              <div className="flex items-center gap-2 text-sm">
                {testResult.success ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span className="text-green-600">{testResult.message}</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4 text-destructive" />
                    <span className="text-destructive">
                      {testResult.message}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button disabled={isSubmitting} type="submit">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
