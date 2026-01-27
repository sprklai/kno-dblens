import { Database, Plus, Power, RefreshCw, Shield } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ConnectionDialogSimple } from "@/components/ConnectionDialogSimple";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { toast } from "sonner";

export function ConnectionStatus() {
  const { workspaces, activeWorkspaceId, connectionStatus, disconnect, refreshConnectionStatus } =
    useWorkspaceStore();
  const [showConnectionDialog, setShowConnectionDialog] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  // Track previous connection status for showing toasts
  const previousConnectionStatus = useRef<"connected" | "disconnected" | "connecting">("disconnected");

  useEffect(() => {
    // Show toast when connection status changes (but not on initial render)
    if (previousConnectionStatus.current !== connectionStatus && previousConnectionStatus.current !== "disconnected") {
      const wasConnected = previousConnectionStatus.current === "connected";
      const isConnected = connectionStatus === "connected";

      if (wasConnected && !isConnected) {
        toast.error("Database connection lost", {
          description: "Showing cached data. Check your connection.",
        });
      } else if (!wasConnected && isConnected) {
        toast.success("Database connected", {
          description: `${activeWorkspace?.name || "Database"} is now accessible.`,
        });
      }

      previousConnectionStatus.current = connectionStatus;
    }
  }, [connectionStatus, activeWorkspace?.name]);

  // Refresh connection status every 10 minutes (runs even when disconnected to auto-reconnect if DB becomes available)
  useEffect(() => {
    if (!activeWorkspaceId) return; // Don't run if there's no active workspace

    const interval = setInterval(async () => {
      setIsRefreshing(true);
      try {
        await refreshConnectionStatus();
      } finally {
        setIsRefreshing(false);
      }
    }, 10 * 60 * 1000); // 10 minutes

    return () => clearInterval(interval);
  }, [activeWorkspaceId, refreshConnectionStatus]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await refreshConnectionStatus();
    } finally {
      setIsRefreshing(false);
    }
  }, [refreshConnectionStatus]);

  const handleDisconnect = useCallback(async () => {
    try {
      await disconnect();
      toast.info("Disconnected", {
        description: "Database disconnected. Showing cached data.",
      });
    } catch (error) {
      toast.error("Disconnect failed", {
        description: error instanceof Error ? error.message : "Failed to disconnect",
      });
    }
  }, [disconnect]);

  const isDisconnected = connectionStatus === "disconnected" || !activeWorkspace;

  return (
    <>
      {isDisconnected ? (
        <div className="flex items-center gap-2">
          <Badge variant="outline">
            <Database className="mr-1 h-3 w-3" />
            Disconnected
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={handleRefresh}
            disabled={isRefreshing}
            title="Check connection status"
          >
            <RefreshCw className={`mr-1 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            Check Connection
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowConnectionDialog(true)}
          >
            <Plus className="mr-1 h-4 w-4" />
            New Connection
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Tooltip content={
            <div className="space-y-1">
              <p className="font-semibold">{activeWorkspace.name}</p>
              <p className="text-xs text-muted-foreground">
                {activeWorkspace.database_type} • {activeWorkspace.id.slice(0, 8)}
              </p>
              <p className="text-xs text-muted-foreground">
                Read-only mode (safe browsing)
              </p>
            </div>
          }>
            <div className="flex items-center gap-2">
              <Badge variant="success">
                <Database className="mr-1 h-3 w-3" />
                Connected
              </Badge>
              <Shield className="h-4 w-4 text-muted-foreground" />
            </div>
          </Tooltip>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleRefresh}
            disabled={isRefreshing}
            title="Refresh connection status"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleDisconnect}
            title="Disconnect"
          >
            <Power className="h-4 w-4" />
          </Button>
        </div>
      )}

      {showConnectionDialog && (
        <ConnectionDialogSimple
          open={showConnectionDialog}
          onOpenChange={setShowConnectionDialog}
        />
      )}
    </>
  );
}
