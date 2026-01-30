import { zodResolver } from "@hookform/resolvers/zod";
import { invoke } from "@tauri-apps/api/core";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

/** Result from parsing a MongoDB connection string */
interface ParsedMongoConnectionString {
  valid: boolean;
  host: string | null;
  port: number | null;
  database: string | null;
  username: string | null;
  requiresAuth: boolean;
  useTls: boolean;
  authMechanism: string | null;
  replicaSet: string | null;
  authSource: string | null;
  directConnection: boolean;
  error: string | null;
}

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

type DatabaseType = "SQLite" | "PostgreSQL" | "MySQL" | "MongoDB";

// Unified schema that works with react-hook-form
const connectionSchema = z
  .object({
    name: z.string().min(1, "Workspace name is required"),
    databaseType: z.enum(["SQLite", "PostgreSQL", "MySQL", "MongoDB"]),
    // SQLite fields
    dbPath: z.string().optional(),
    // Network database fields
    host: z.string().optional(),
    port: z.number().optional(),
    database: z.string().optional(),
    username: z.string().optional(),
    password: z.string().optional(),
    // MongoDB-specific fields
    connectionString: z.string().optional(),
    authDatabase: z.string().optional(),
    authMechanism: z.string().optional(),
    useTls: z.boolean().optional(),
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
    } else if (data.databaseType === "MongoDB") {
      // MongoDB: host and database required, username optional for local dev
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
    } else {
      // PostgreSQL/MySQL: all fields required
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
  const [isParsingConnectionString, setIsParsingConnectionString] =
    useState(false);
  const [connectionStringError, setConnectionStringError] = useState<
    string | null
  >(null);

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
      connectionString: "",
      authDatabase: "admin",
      authMechanism: "SCRAM-SHA-256",
      useTls: false,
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
      case "MongoDB":
        return 27017;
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
    // Reset connection string parsing state
    setConnectionStringError(null);
  };

  /**
   * Parse MongoDB connection string and auto-fill form fields
   */
  const handleConnectionStringChange = useCallback(
    async (connectionString: string) => {
      setValue("connectionString", connectionString);
      setConnectionStringError(null);

      // Only parse if it looks like a MongoDB connection string
      if (
        !connectionString.startsWith("mongodb://") &&
        !connectionString.startsWith("mongodb+srv://")
      ) {
        if (connectionString.trim() !== "") {
          setConnectionStringError(
            "Connection string must start with 'mongodb://' or 'mongodb+srv://'"
          );
        }
        return;
      }

      setIsParsingConnectionString(true);

      try {
        const parsed = await invoke<ParsedMongoConnectionString>(
          "parse_mongodb_connection_string_command",
          { connectionString }
        );

        if (parsed.valid) {
          // Auto-fill the form fields
          if (parsed.host) setValue("host", parsed.host);
          if (parsed.port) setValue("port", parsed.port);
          if (parsed.database) setValue("database", parsed.database);
          if (parsed.username) setValue("username", parsed.username);
          if (parsed.authSource) setValue("authDatabase", parsed.authSource);
          if (parsed.authMechanism)
            setValue("authMechanism", parsed.authMechanism);
          setValue("useTls", parsed.useTls);
          setConnectionStringError(null);
        } else {
          setConnectionStringError(parsed.error || "Invalid connection string");
        }
      } catch (error) {
        setConnectionStringError(
          error instanceof Error
            ? error.message
            : "Failed to parse connection string"
        );
      } finally {
        setIsParsingConnectionString(false);
      }
    },
    [setValue]
  );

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
    } else if (watchedDatabaseType === "MongoDB") {
      // MongoDB: host and database required, username optional
      const port = watch("port") ?? getDefaultPort(watchedDatabaseType);
      if (!watchedHost || !watchedDatabase) {
        setTestResult({
          success: false,
          message: "Please fill in host and database name",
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
          username: watchedUsername || undefined,
          password: watch("password") || undefined,
          authDatabase: watch("authDatabase") || "admin",
          useTls: watch("useTls") || false,
          sshTunnel: useSshTunnel ? sshConfig : undefined,
        };

        const result = await testConnection(formValues);

        if (result.success) {
          setTestResult({
            success: true,
            message: `Connection successful! Found ${result.metadata?.table_count || 0} collections`,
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
      } else if (data.databaseType === "MongoDB") {
        workspaceId = await createWorkspace({
          name: data.name,
          databaseType: "MongoDB",
          host: data.host ?? "",
          port: data.port ?? getDefaultPort("MongoDB"),
          database: data.database ?? "",
          username: data.username || undefined,
          password: data.password || undefined,
          authDatabase: data.authDatabase || "admin",
          useTls: data.useTls || false,
          sshTunnel: useSshTunnel ? sshConfig : undefined,
        });

        // Save connection details to Tauri store for MongoDB
        try {
          await invoke("save_connection_details_command", {
            workspaceId,
            databaseType: "MongoDB",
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
        }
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
    setConnectionStringError(null);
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
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="SQLite">SQLite</TabsTrigger>
              <TabsTrigger value="PostgreSQL">PostgreSQL</TabsTrigger>
              <TabsTrigger value="MySQL">MySQL</TabsTrigger>
              <TabsTrigger value="MongoDB">MongoDB</TabsTrigger>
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

            {/* MongoDB tab */}
            <TabsContent value="MongoDB" className="space-y-4">
              <div className="space-y-3">
                {/* Connection String Input */}
                <div className="space-y-2">
                  <Label htmlFor="connectionString">
                    Connection String (optional)
                  </Label>
                  <div className="relative">
                    <textarea
                      id="connectionString"
                      className="flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 font-mono text-xs"
                      placeholder="mongodb://username:password@localhost:27017/mydb?authSource=admin"
                      {...register("connectionString")}
                      onChange={(e) =>
                        handleConnectionStringChange(e.target.value)
                      }
                    />
                    {isParsingConnectionString && (
                      <div className="absolute right-2 top-2">
                        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Paste a connection string to auto-fill the fields below
                  </p>
                  {connectionStringError && (
                    <p className="text-sm text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      {connectionStringError}
                    </p>
                  )}
                </div>

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-background px-2 text-muted-foreground">
                      Or enter details manually
                    </span>
                  </div>
                </div>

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
                      placeholder={getDefaultPort("MongoDB").toString()}
                      type="number"
                      {...register("port", { valueAsNumber: true })}
                    />
                    <p className="text-xs text-muted-foreground">
                      Default: {getDefaultPort("MongoDB")}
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
                    placeholder="mydb"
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
                    <Label htmlFor="username">Username (optional)</Label>
                    <Input
                      id="username"
                      placeholder="admin"
                      {...register("username")}
                    />
                    <p className="text-xs text-muted-foreground">
                      Optional for local development
                    </p>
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

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="authDatabase">Auth Database</Label>
                    <Input
                      id="authDatabase"
                      placeholder="admin"
                      {...register("authDatabase")}
                    />
                    <p className="text-xs text-muted-foreground">
                      Usually "admin" for authentication
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="authMechanism">Auth Mechanism</Label>
                    <select
                      id="authMechanism"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      {...register("authMechanism")}
                    >
                      <option value="SCRAM-SHA-256">SCRAM-SHA-256</option>
                      <option value="SCRAM-SHA-1">SCRAM-SHA-1</option>
                      <option value="MONGODB-X509">MONGODB-X509</option>
                      <option value="PLAIN">PLAIN</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    className="h-4 w-4"
                    id="use-tls"
                    type="checkbox"
                    {...register("useTls")}
                  />
                  <Label className="cursor-pointer" htmlFor="use-tls">
                    Use TLS/SSL encryption
                  </Label>
                </div>
              </div>

              {/* SSH Tunnel Configuration */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    checked={useSshTunnel}
                    className="h-4 w-4"
                    id="use-ssh-mongo"
                    type="checkbox"
                    onChange={(e) => setUseSshTunnel(e.target.checked)}
                  />
                  <Label className="cursor-pointer" htmlFor="use-ssh-mongo">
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
                (watchedDatabaseType === "MongoDB" &&
                  (!watchedHost || !watchedDatabase)) ||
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
