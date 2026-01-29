import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useState } from "react";

import type { ConnectionMethodType } from "@/types/database-registry";
import type { SshConfig } from "@/types/workspace";

import {
  ConnectionMethodSelector,
  DatabaseTypeSelector,
  DynamicDatabaseForm,
  SshTunnelConfig,
} from "@/components/connection-methods";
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
import {
  ConnectionMethodType as CMT,
  DatabaseType,
  DATABASE_REGISTRY,
} from "@/types/database-registry";

interface ConnectionDialogV2Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Database-agnostic connection dialog using the registry architecture.
 *
 * This dialog is future-proof - adding a new database type requires only:
 * 1. Backend: Implement DatabaseProvider trait
 * 2. Frontend: Add entry to DATABASE_REGISTRY
 *
 * No UI code changes needed!
 */
export function ConnectionDialogV2({
  open,
  onOpenChange,
}: ConnectionDialogV2Props) {
  const { createWorkspace, testConnection, testSshConnection } =
    useWorkspaceStore();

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

  // Update connection method when database type changes
  const handleDatabaseTypeChange = (newType: DatabaseType) => {
    setSelectedDatabaseType(newType);
    setDatabaseConfig({});
    setUseSshTunnel(false);
    setSshConfig(undefined);
    setTestResult(null);
    setErrors({});

    // Set default connection method
    const methods = DATABASE_REGISTRY[newType].supportedConnectionMethods;
    setSelectedConnectionMethod(methods[0]);
  };

  const handleConnectionMethodChange = (method: ConnectionMethodType) => {
    setSelectedConnectionMethod(method);
    if (method !== CMT.SshTunnel) {
      setUseSshTunnel(false);
      setSshConfig(undefined);
    }
    setTestResult(null);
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
        case DatabaseType.MySQL: {
          connectionParams = {
            databaseType: selectedDatabaseType,
            host: databaseConfig.host as string,
            port: databaseConfig.port as number,
            database: databaseConfig.database as string,
            username: databaseConfig.username as string,
            password: databaseConfig.password as string | undefined,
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
      let workspaceId: string;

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
        case DatabaseType.MySQL: {
          workspaceId = await createWorkspace({
            name: workspaceName,
            databaseType: selectedDatabaseType,
            host: databaseConfig.host as string,
            port: databaseConfig.port as number,
            database: databaseConfig.database as string,
            username: databaseConfig.username as string,
            password: databaseConfig.password as string | undefined,
            sshTunnel: useSshTunnel ? sshConfig : undefined,
          });

          // Save connection details to Tauri store
          try {
            await invoke("save_connection_details_command", {
              workspaceId,
              databaseType: selectedDatabaseType,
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
          throw new Error(`Unsupported database type: ${selectedDatabaseType}`);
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
      console.error("Failed to create workspace:", error);
      setTestResult({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to create workspace",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setWorkspaceName("");
    setDatabaseConfig({});
    setUseSshTunnel(false);
    setSshConfig(undefined);
    setTestResult(null);
    setErrors({});
    onOpenChange(false);
  };

  const metadata = DATABASE_REGISTRY[selectedDatabaseType];
  const supportsSsh = metadata.capabilities.supportsSsh;
  const hasMultipleConnectionMethods =
    metadata.supportedConnectionMethods.length > 1;

  // Debug logging
  console.log("ConnectionDialogV2 render:", {
    selectedDatabaseType,
    selectedConnectionMethod,
    hasMultipleConnectionMethods,
    fieldsCount: metadata.fields.length,
    databaseConfig,
  });

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-[95vw] sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Database Connection</DialogTitle>
          <DialogDescription>
            Connect to a database to start exploring its schema.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-6" onSubmit={handleSubmit}>
          {/* DEBUG: Test that form renders */}
          <div className="p-4 bg-blue-100 dark:bg-blue-900 rounded">
            DEBUG: Form is rendering. Selected: {selectedDatabaseType}
          </div>

          {/* Workspace Name */}
          <div className="space-y-2">
            <Label htmlFor="workspace-name">Workspace Name</Label>
            <Input
              id="workspace-name"
              placeholder="My Database"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
            />
            {errors.name && (
              <p className="text-sm text-destructive">{errors.name}</p>
            )}
          </div>

          {/* Database Type Selector */}
          <DatabaseTypeSelector
            selectedType={selectedDatabaseType}
            onTypeChange={handleDatabaseTypeChange}
            disabled={isSubmitting}
          />

          {/* Connection Method Selector (if multiple methods available) */}
          {hasMultipleConnectionMethods && (
            <ConnectionMethodSelector
              databaseType={selectedDatabaseType}
              selectedMethod={selectedConnectionMethod}
              onMethodChange={handleConnectionMethodChange}
              disabled={isSubmitting}
            />
          )}

          {/* Database Configuration Form */}
          <div className="space-y-3">
            <Label className="text-base font-semibold">
              Database Configuration
            </Label>
            <p className="text-xs text-muted-foreground">
              Selected: {selectedDatabaseType} ({metadata.fields.length} fields)
            </p>
            <DynamicDatabaseForm
              databaseType={selectedDatabaseType}
              config={databaseConfig}
              onChange={setDatabaseConfig}
              errors={errors}
              onFilePick={async ({ accept }) => {
                try {
                  const selected = await openDialog({
                    multiple: false,
                    directory: false,
                    title: "Select Database File",
                    filters: [
                      {
                        name: "Database Files",
                        extensions: accept
                          ?.split(",")
                          .map((e) => e.replace(".", "")) || ["*"],
                      },
                      {
                        name: "All Files",
                        extensions: ["*"],
                      },
                    ],
                  });

                  if (selected && typeof selected === "string") {
                    return selected;
                  }
                  return null;
                } catch (error) {
                  console.error("Failed to open file picker:", error);
                  return null;
                }
              }}
            />
          </div>

          {/* SSH Tunnel (if selected method supports it) */}
          {supportsSsh && selectedConnectionMethod === CMT.SshTunnel && (
            <div className="space-y-2">
              <SshTunnelConfig
                enabled={useSshTunnel}
                config={sshConfig}
                onChange={(config) => {
                  setUseSshTunnel(!!config);
                  setSshConfig(config);
                }}
                onTestConnection={handleTestSshConnection}
              />
            </div>
          )}

          {/* Test Result */}
          {testResult && (
            <div
              className={`flex items-center gap-2 rounded-md border p-3 text-sm ${
                testResult.success
                  ? "border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950"
                  : "border-destructive bg-destructive/10"
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-500" />
              ) : (
                <AlertCircle className="h-4 w-4 text-destructive" />
              )}
              <span
                className={
                  testResult.success
                    ? "text-green-600 dark:text-green-500"
                    : "text-destructive"
                }
              >
                {testResult.message}
              </span>
            </div>
          )}

          {/* Dialog Footer */}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleTestConnection}
              disabled={isTestingConnection || isSubmitting}
            >
              {isTestingConnection && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Test Connection
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Workspace
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
