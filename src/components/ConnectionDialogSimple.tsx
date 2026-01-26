import { zodResolver } from "@hookform/resolvers/zod";
import { invoke } from "@tauri-apps/api/core";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import type { SshConfig } from "@/types/workspace";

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

interface ConnectionDialogSimpleProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ConnectionDialogSimple({
  open,
  onOpenChange,
}: ConnectionDialogSimpleProps) {
  const { createWorkspace, testConnection, testSshConnection } =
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
    // Reset SSH when switching database types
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
      let workspaceId: string;

      if (data.databaseType === "SQLite") {
        workspaceId = await createWorkspace({
          name: data.name,
          databaseType: "SQLite",
          dbPath: data.dbPath ?? "",
        });
      } else {
        workspaceId = await createWorkspace({
          name: data.name,
          databaseType: data.databaseType,
          host: data.host ?? "",
          port: data.port ?? getDefaultPort(data.databaseType),
          database: data.database ?? "",
          username: data.username ?? "",
          password: data.password,
          sshTunnel: useSshTunnel ? sshConfig : undefined,
        });

        // Save connection details to Tauri store for PostgreSQL/MySQL
        try {
          await invoke("save_connection_details_command", {
            workspaceId,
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
          // Don't fail the creation if store save fails
        }
      }

      reset();
      setTestResult(null);
      setUseSshTunnel(false);
      setSshConfig(undefined);
      onOpenChange(false);
    } catch (error) {
      console.error("Failed to create workspace:", error);
      setTestResult({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to create workspace",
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
      <DialogContent className="max-w-[95vw] sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Database Connection</DialogTitle>
          <DialogDescription>
            Connect to a database to start exploring its schema.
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
                    <Label htmlFor="password">Password (optional)</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        placeholder="Password"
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
                    <Label htmlFor="password">Password (optional)</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        placeholder="Password"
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
              Connect
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
