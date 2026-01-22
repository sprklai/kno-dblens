import { invoke } from "@tauri-apps/api/core";
import {
  Calendar,
  Clock,
  Database,
  File,
  FolderOpen,
  HardDrive,
  Info,
  Link2,
  Server,
  Table2,
} from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface DatabaseStats {
  tableCount: number;
  relationshipCount: number;
  columnCount: number;
  indexCount: number;
  fileSize: number | null;
}

export function MetadataPanel() {
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const schema = useSchemaStore((state) => state.schema);

  const [fileSize, setFileSize] = useState<number | null>(null);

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

  if (!activeWorkspace) {
    return (
      <div className="flex h-full items-center justify-center p-12">
        <p className="text-lg text-muted-foreground">No workspace selected</p>
      </div>
    );
  }

  const stats: DatabaseStats = {
    tableCount: schema?.tables.length ?? 0,
    relationshipCount: schema?.relationships.length ?? 0,
    columnCount: schema?.columns.length ?? 0,
    indexCount: schema?.indexes?.length ?? 0,
    fileSize,
  };

  const connectionConfig = activeWorkspace.connection_config;

  const getConnectionDetails = () => {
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

  const connectionDetails = getConnectionDetails();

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
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                  <Database className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h2 className="font-semibold">{activeWorkspace.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    {connectionDetails.type} Database
                  </p>
                </div>
              </div>
            </div>

            <div className="divide-y divide-border">
              {/* Database Type */}
              <MetadataRow
                icon={HardDrive}
                label="Database Type"
                value={connectionDetails.type}
              />

              {/* Location */}
              <MetadataRow
                icon={connectionDetails.icon}
                label={connectionDetails.locationType}
                value={connectionDetails.location}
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
              {"username" in connectionDetails &&
                connectionDetails.username && (
                  <MetadataRow
                    icon={Server}
                    label="Username"
                    value={connectionDetails.username}
                  />
                )}

              {/* File Size (SQLite only) */}
              {stats.fileSize !== null && (
                <MetadataRow
                  icon={File}
                  label="File Size"
                  value={formatFileSize(stats.fileSize)}
                />
              )}
            </div>
          </div>

          {/* Statistics Card */}
          <div className="rounded-xl border border-border bg-card">
            <div className="border-b border-border px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
                  <Table2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <h2 className="font-semibold">Schema Statistics</h2>
                  <p className="text-xs text-muted-foreground">
                    Overview of database objects
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
              <StatBox
                label="Tables"
                value={stats.tableCount}
                icon={Table2}
                color="blue"
              />
              <StatBox
                label="Columns"
                value={stats.columnCount}
                icon={Database}
                color="purple"
              />
              <StatBox
                label="Relationships"
                value={stats.relationshipCount}
                icon={Link2}
                color="emerald"
              />
              <StatBox
                label="Indexes"
                value={stats.indexCount}
                icon={HardDrive}
                color="amber"
              />
            </div>
          </div>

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

interface StatBoxProps {
  label: string;
  value: number;
  icon: React.ElementType;
  color: "blue" | "purple" | "emerald" | "amber";
}

function StatBox({ label, value, icon: Icon, color }: StatBoxProps) {
  const colorClasses = {
    blue: "bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400",
    purple:
      "bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400",
    emerald:
      "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400",
    amber:
      "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400",
  };

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-4">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg",
            colorClasses[color]
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </div>
    </div>
  );
}
