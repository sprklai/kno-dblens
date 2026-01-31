import { invoke } from "@tauri-apps/api/core";
import {
  Calendar,
  Check,
  Clock,
  Database,
  File,
  FolderOpen,
  getDatabaseIcon,
  HardDrive,
  Info,
  Lock,
  Pencil,
  Server,
  Shield,
  X,
} from "@/lib/icons";
import { useEffect, useState } from "react";

import { DatabaseType } from "@/types/database-registry";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface ConnectionDetails {
  workspaceId: string;
  databaseType: string;
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  sshEnabled?: boolean;
  sshHost?: string;
  sshPort?: number;
  sshUsername?: string;
  lastUpdated: string;
}

export function MetadataPanel() {
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );

  const [fileSize, setFileSize] = useState<number | null>(null);
  const [connectionDetails, setConnectionDetails] =
    useState<ConnectionDetails | null>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState("");
  const renameWorkspace = useWorkspaceStore((state) => state.renameWorkspace);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  useEffect(() => {
    async function fetchFileSize() {
      if (!activeWorkspaceId || !activeWorkspace?.connection_config.SQLite)
        return;

      try {
        const result = await invoke<{ file_size: number }>(
          "test_connection_command",
          {
            dbPath: activeWorkspace.connection_config.SQLite.path,
          }
        );
        if (result && "metadata" in result) {
          setFileSize(
            (result as { metadata?: { file_size: number } }).metadata
              ?.file_size ?? null
          );
        }
      } catch {
        // File size not available
      }
    }

    fetchFileSize();
  }, [activeWorkspaceId, activeWorkspace]);

  useEffect(() => {
    async function fetchConnectionDetails() {
      if (!activeWorkspaceId) return;

      try {
        const result = await invoke<ConnectionDetails | null>(
          "load_connection_details_command",
          { workspaceId: activeWorkspaceId }
        );
        setConnectionDetails(result);
      } catch {
        setConnectionDetails(null);
      }
    }

    fetchConnectionDetails();
  }, [activeWorkspaceId]);

  const handleStartEdit = () => {
    if (activeWorkspace) {
      setEditedName(activeWorkspace.name);
      setIsEditingName(true);
    }
  };

  const handleSaveEdit = async () => {
    if (!activeWorkspaceId || !editedName.trim()) return;

    try {
      await renameWorkspace(activeWorkspaceId, editedName.trim());
      setIsEditingName(false);
    } catch (error) {
      console.error("Failed to rename workspace:", error);
    }
  };

  const handleCancelEdit = () => {
    setIsEditingName(false);
    setEditedName("");
  };

  if (!activeWorkspace) {
    return (
      <div className="flex h-full items-center justify-center p-12">
        <p className="text-lg text-muted-foreground">No workspace selected</p>
      </div>
    );
  }

  const connectionConfig = activeWorkspace.connection_config;

  const getConnectionInfo = () => {
    if (connectionConfig.SQLite) {
      return {
        type: "SQLite",
        location: connectionConfig.SQLite.path,
        locationType: "File Path",
        readOnly: connectionConfig.SQLite.read_only,
        icon: File,
      };
    }
    if (connectionConfig.PostgreSQL) {
      const pg = connectionConfig.PostgreSQL;
      return {
        type: "PostgreSQL",
        location: `${pg.host}:${pg.port}/${pg.database}`,
        locationType: "Server",
        username: pg.username,
        icon: Server,
      };
    }
    if (connectionConfig.MySQL) {
      const mysql = connectionConfig.MySQL;
      return {
        type: "MySQL",
        location: `${mysql.host}:${mysql.port}/${mysql.database}`,
        locationType: "Server",
        username: mysql.username,
        icon: Server,
      };
    }
    return {
      type: activeWorkspace.database_type,
      location: "Unknown",
      locationType: "Unknown",
      icon: Database,
    };
  };

  const connectionInfo = getConnectionInfo();

  // Get database-type-specific icon
  const dbType = (activeWorkspace.database_type ?? "SQLite") as DatabaseType;
  const DbIcon = getDatabaseIcon(dbType);

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateString;
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024)
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-border px-6 py-5">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-900/30">
            <Info className="h-6 w-6 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Database Metadata
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Connection details and database information
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-4xl space-y-6">
          {/* Database Info Card */}
          <div className="rounded-xl border border-border bg-card">
            <div className="border-b border-border px-6 py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <DbIcon className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    {isEditingName ? (
                      <div className="flex items-center gap-2">
                        <Input
                          value={editedName}
                          onChange={(e) => setEditedName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveEdit();
                            if (e.key === "Escape") handleCancelEdit();
                          }}
                          className="h-8 text-sm font-semibold"
                          autoFocus
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0"
                          onClick={handleSaveEdit}
                        >
                          <Check className="h-4 w-4 text-green-600" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0"
                          onClick={handleCancelEdit}
                        >
                          <X className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    ) : (
                      <h2 className="font-semibold">{activeWorkspace.name}</h2>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {connectionInfo.type} Database
                    </p>
                  </div>
                </div>
                {!isEditingName && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0"
                    onClick={handleStartEdit}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>

            <div className="divide-y divide-border">
              {/* Database Type */}
              <MetadataRow
                icon={HardDrive}
                label="Database Type"
                value={connectionInfo.type}
              />

              {/* Location */}
              <MetadataRow
                icon={connectionInfo.icon}
                label={connectionInfo.locationType}
                value={connectionInfo.location}
                mono
              />

              {/* Read Only (SQLite only) */}
              {connectionConfig.SQLite && (
                <MetadataRow
                  icon={FolderOpen}
                  label="Access Mode"
                  value={
                    connectionConfig.SQLite.read_only
                      ? "Read Only"
                      : "Read/Write"
                  }
                />
              )}

              {/* Username (PostgreSQL/MySQL) */}
              {"username" in connectionInfo && connectionInfo.username && (
                <MetadataRow
                  icon={Server}
                  label="Username"
                  value={connectionInfo.username}
                />
              )}

              {/* File Size (SQLite only) */}
              {fileSize !== null && (
                <MetadataRow
                  icon={File}
                  label="File Size"
                  value={formatFileSize(fileSize)}
                />
              )}
            </div>
          </div>

          {/* Connection Details Card (from Tauri store) */}
          {connectionDetails && (
            <div className="rounded-xl border border-border bg-card">
              <div className="border-b border-border px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-100 dark:bg-green-900/30">
                    <Shield className="h-5 w-5 text-green-600 dark:text-green-400" />
                  </div>
                  <div>
                    <h2 className="font-semibold">Connection Details</h2>
                    <p className="text-xs text-muted-foreground">
                      Saved connection information
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-border">
                {/* Database Type */}
                <MetadataRow
                  icon={HardDrive}
                  label="Database Type"
                  value={connectionDetails.databaseType}
                />

                {/* Host (for PostgreSQL/MySQL) */}
                {connectionDetails.host && (
                  <MetadataRow
                    icon={Server}
                    label="Host"
                    value={connectionDetails.host}
                    mono
                  />
                )}

                {/* Port (for PostgreSQL/MySQL) */}
                {connectionDetails.port && (
                  <MetadataRow
                    icon={Server}
                    label="Port"
                    value={connectionDetails.port.toString()}
                  />
                )}

                {/* Database Name (for PostgreSQL/MySQL) */}
                {connectionDetails.database && (
                  <MetadataRow
                    icon={Database}
                    label="Database"
                    value={connectionDetails.database}
                    mono
                  />
                )}

                {/* Username (for PostgreSQL/MySQL) */}
                {connectionDetails.username && (
                  <MetadataRow
                    icon={Server}
                    label="Username"
                    value={connectionDetails.username}
                  />
                )}

                {/* SSH Tunnel Status */}
                {connectionDetails.sshEnabled !== undefined && (
                  <MetadataRow
                    icon={Lock}
                    label="SSH Tunnel"
                    value={
                      connectionDetails.sshEnabled ? "Enabled" : "Disabled"
                    }
                  />
                )}

                {/* SSH Host (if enabled) */}
                {connectionDetails.sshEnabled && connectionDetails.sshHost && (
                  <MetadataRow
                    icon={Shield}
                    label="SSH Host"
                    value={`${connectionDetails.sshHost}:${connectionDetails.sshPort ?? 22}`}
                    mono
                  />
                )}

                {/* SSH Username (if enabled) */}
                {connectionDetails.sshEnabled &&
                  connectionDetails.sshUsername && (
                    <MetadataRow
                      icon={Server}
                      label="SSH Username"
                      value={connectionDetails.sshUsername}
                    />
                  )}

                {/* Last Updated */}
                <MetadataRow
                  icon={Clock}
                  label="Last Updated"
                  value={formatDate(connectionDetails.lastUpdated)}
                />
              </div>
            </div>
          )}

          {/* Timestamps Card */}
          <div className="rounded-xl border border-border bg-card">
            <div className="border-b border-border px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/30">
                  <Calendar className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                </div>
                <div>
                  <h2 className="font-semibold">Timestamps</h2>
                  <p className="text-xs text-muted-foreground">
                    Workspace activity history
                  </p>
                </div>
              </div>
            </div>

            <div className="divide-y divide-border">
              <MetadataRow
                icon={Calendar}
                label="Created"
                value={formatDate(activeWorkspace.created_at)}
              />
              <MetadataRow
                icon={Clock}
                label="Last Accessed"
                value={formatDate(activeWorkspace.last_accessed)}
              />
            </div>
          </div>

          {/* Workspace ID Card */}
          <div className="rounded-xl border border-border bg-card">
            <div className="border-b border-border px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                  <Info className="h-5 w-5 text-muted-foreground" />
                </div>
                <div>
                  <h2 className="font-semibold">Technical Details</h2>
                  <p className="text-xs text-muted-foreground">
                    Internal identifiers
                  </p>
                </div>
              </div>
            </div>

            <div className="divide-y divide-border">
              <MetadataRow
                icon={Database}
                label="Workspace ID"
                value={activeWorkspace.id}
                mono
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface MetadataRowProps {
  icon: React.ElementType;
  label: string;
  value: string;
  mono?: boolean;
}

function MetadataRow({ icon: Icon, label, value, mono }: MetadataRowProps) {
  return (
    <div className="flex items-center justify-between px-6 py-4">
      <div className="flex items-center gap-3">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
      <span
        className={cn(
          "text-sm font-medium",
          mono && "font-mono text-xs break-all text-right max-w-[60%]"
        )}
      >
        {value}
      </span>
    </div>
  );
}
