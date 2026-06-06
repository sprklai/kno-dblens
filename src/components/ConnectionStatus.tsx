import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { Database, Power, RefreshCw, Shield } from "@/lib/icons";
import { showError, showInfo, showSuccess } from "@/lib/toast";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function ConnectionStatus() {
  const { t } = useTranslation("connection");
  const {
    workspaces,
    activeWorkspaceId,
    connectionStatus,
    disconnect,
    refreshConnectionStatus,
  } = useWorkspaceStore();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  // Track previous connection status for showing toasts
  const previousConnectionStatus = useRef<
    "connected" | "disconnected" | "connecting"
  >("disconnected");

  useEffect(() => {
    // Show toast when connection status changes (but not on initial render)
    if (
      previousConnectionStatus.current !== connectionStatus &&
      previousConnectionStatus.current !== "disconnected"
    ) {
      const wasConnected = previousConnectionStatus.current === "connected";
      const isConnected = connectionStatus === "connected";

      if (wasConnected && !isConnected) {
        showError(t("toasts.connectionLost"), {
          description: t("toasts.connectionLostDescription"),
        });
      } else if (!wasConnected && isConnected) {
        showSuccess(t("toasts.databaseConnected"), {
          description: t("toasts.databaseConnectedDescription", {
            name: activeWorkspace?.name || "Database",
          }),
        });
      }

      previousConnectionStatus.current = connectionStatus;
    }
  }, [connectionStatus, activeWorkspace?.name, t]);

  // Refresh connection status every 10 minutes (runs even when disconnected to auto-reconnect if DB becomes available)
  useEffect(() => {
    if (!activeWorkspaceId) return; // Don't run if there's no active workspace

    const interval = setInterval(
      async () => {
        setIsRefreshing(true);
        try {
          await refreshConnectionStatus();
        } finally {
          setIsRefreshing(false);
        }
      },
      10 * 60 * 1000
    ); // 10 minutes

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
      showInfo(t("toasts.disconnected"), {
        description: t("toasts.disconnectedDescription"),
      });
    } catch (error) {
      showError(t("toasts.disconnectFailed"), {
        description:
          error instanceof Error ? error.message : t("toasts.disconnectFailed"),
      });
    }
  }, [disconnect, t]);

  const isDisconnected =
    connectionStatus === "disconnected" || !activeWorkspace;

  return (
    <>
      {isDisconnected ? (
        <div className="flex items-center gap-2">
          <Badge variant="outline">
            <Database className="mr-1 h-3 w-3" />
            {t("status.disconnected")}
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={handleRefresh}
            disabled={isRefreshing}
            title={t("status.checkConnectionTitle")}
          >
            <RefreshCw
              className={`mr-1 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
            />
            {t("status.checkConnection")}
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Tooltip
            content={
              <div className="space-y-1">
                <p className="font-semibold">{activeWorkspace.name}</p>
                <p className="text-xs text-muted-foreground">
                  {activeWorkspace.database_type} •{" "}
                  {activeWorkspace.id.slice(0, 8)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("status.readOnlyMode")}
                </p>
              </div>
            }
          >
            <div className="flex items-center gap-2">
              <Badge variant="success">
                <Database className="mr-1 h-3 w-3" />
                {t("status.connectedBadge")}
              </Badge>
              <Shield className="h-4 w-4 text-muted-foreground" />
            </div>
          </Tooltip>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleRefresh}
            disabled={isRefreshing}
            title={t("status.refreshConnectionTitle")}
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
            />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleDisconnect}
            title={t("status.disconnectTitle")}
          >
            <Power className="h-4 w-4" />
          </Button>
        </div>
      )}
    </>
  );
}
