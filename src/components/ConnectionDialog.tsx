import { AlertCircle, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { SQLiteFilePicker } from "@/components/SQLiteFilePicker";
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
import { useWorkspaceStore } from "@/stores/workspace-store";

const connectionSchema = z.object({
  name: z.string().min(1, "Workspace name is required"),
  dbPath: z.string().min(1, "Database path is required"),
});

type ConnectionFormData = z.infer<typeof connectionSchema>;

interface RecentFile {
  path: string;
  name: string;
  lastAccessed: string;
}

interface ConnectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ConnectionDialog({
  open,
  onOpenChange,
}: ConnectionDialogProps) {
  const { workspaces, createWorkspace, testConnection } = useWorkspaceStore();
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setValue,
    watch,
    reset,
    setError,
    clearErrors,
  } = useForm<ConnectionFormData>({
    defaultValues: {
      name: "",
      dbPath: "",
    },
  });

  const dbPath = watch("dbPath");

  // Extract recent files from workspaces
  const recentFiles = useMemo<RecentFile[]>(() => {
    const filesMap = new Map<string, RecentFile>();

    for (const ws of workspaces) {
      if (ws.connection_config && typeof ws.connection_config === "object") {
        const config = ws.connection_config as { SQLite?: { path: string } };
        if (config.SQLite?.path) {
          const path = config.SQLite.path;
          // Only add if not already present or if this one is more recent
          const existing = filesMap.get(path);
          if (
            !existing ||
            new Date(ws.last_accessed) > new Date(existing.lastAccessed)
          ) {
            filesMap.set(path, {
              path,
              name: ws.name,
              lastAccessed: ws.last_accessed,
            });
          }
        }
      }
    }

    // Sort by last accessed (most recent first) and limit to 5
    return Array.from(filesMap.values())
      .sort(
        (a, b) =>
          new Date(b.lastAccessed).getTime() -
          new Date(a.lastAccessed).getTime()
      )
      .slice(0, 5);
  }, [workspaces]);

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      reset();
      setTestResult(null);
    }
  }, [open, reset]);

  const handleRecentFileSelect = (file: RecentFile) => {
    setValue("dbPath", file.path);
    // Auto-fill the name with a new name based on the file
    const fileName =
      file.path.split("/").pop()?.replace(".db", "").replace(".sqlite", "") ||
      "";
    setValue("name", fileName || file.name);
    setTestResult(null);
  };

  const handleTestConnection = async () => {
    if (!dbPath) {
      setTestResult({
        success: false,
        message: "Please select a database file first",
      });
      return;
    }

    setIsTestingConnection(true);
    setTestResult(null);

    try {
      const result = await testConnection({
        databaseType: "SQLite",
        dbPath,
      });

      if (result.success) {
        setTestResult({
          success: true,
          message: `Connection successful! Found ${result.metadata?.table_count || 0} tables (${((result.metadata?.file_size || 0) / 1024).toFixed(2)} KB)`,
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

  const onSubmit = async (data: ConnectionFormData) => {
    // Manual validation
    clearErrors();
    const result = connectionSchema.safeParse(data);

    if (!result.success) {
      for (const err of result.error.issues) {
        if (err.path[0] === "name") {
          setError("name", { message: err.message });
        } else if (err.path[0] === "dbPath") {
          setError("dbPath", { message: err.message });
        }
      }
      return;
    }

    try {
      await createWorkspace({
        name: data.name,
        databaseType: "SQLite",
        dbPath: data.dbPath,
      });
      reset();
      setTestResult(null);
      onOpenChange(false);
    } catch (error) {
      // Error is already handled in the store
      console.error("Failed to create workspace:", error);
    }
  };

  const handleClose = () => {
    reset();
    setTestResult(null);
    onOpenChange(false);
  };

  const formatRelativeTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const getFileName = (path: string) => {
    return path.split("/").pop() || path;
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>New Database Connection</DialogTitle>
          <DialogDescription>
            Connect to a SQLite database to start exploring its schema.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          {/* Recent Files Section */}
          {recentFiles.length > 0 && (
            <div className="space-y-2">
              <Label className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-3 w-3" />
                Recent Databases
              </Label>
              <div className="max-h-[120px] overflow-y-auto space-y-1 rounded-md border p-2">
                {recentFiles.map((file) => (
                  <button
                    className={`w-full text-left px-2 py-1.5 rounded-sm text-sm hover:bg-accent transition-colors flex items-center justify-between group ${dbPath === file.path ? "bg-accent" : ""}`}
                    key={file.path}
                    type="button"
                    onClick={() => handleRecentFileSelect(file)}
                  >
                    <span className="truncate flex-1 mr-2 font-medium">
                      {getFileName(file.path)}
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatRelativeTime(file.lastAccessed)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="name">Workspace Name</Label>
            <Input id="name" placeholder="My Database" {...register("name")} />
            {errors.name && (
              <p className="text-sm text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="dbPath">Database File</Label>
            <SQLiteFilePicker
              error={errors.dbPath?.message}
              value={dbPath}
              onChange={(value) => setValue("dbPath", value)}
            />
          </div>

          {/* Test Connection Button */}
          <div className="flex items-center gap-2">
            <Button
              disabled={isTestingConnection || !dbPath}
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
