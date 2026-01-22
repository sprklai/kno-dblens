import { Database, Plus, Power, Shield } from "lucide-react";
import { useState } from "react";

import { ConnectionDialogSimple } from "@/components/ConnectionDialogSimple";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function ConnectionStatus() {
  const { workspaces, activeWorkspaceId, connectionStatus, disconnect } =
    useWorkspaceStore();
  const [showConnectionDialog, setShowConnectionDialog] = useState(false);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  if (connectionStatus === "disconnected" || !activeWorkspace) {
    return (
      <>
        <div className="flex items-center gap-2">
          <Badge variant="outline">
            <Database className="mr-1 h-3 w-3" />
            Disconnected
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowConnectionDialog(true)}
          >
            <Plus className="mr-1 h-4 w-4" />
            New Connection
          </Button>
        </div>
        {showConnectionDialog && (
          <ConnectionDialogSimple
            open={showConnectionDialog}
            onOpenChange={setShowConnectionDialog}
          />
        )}
      </>
    );
  }

  const dbPath = activeWorkspace.connection_config.SQLite?.path || "Unknown";

  const tooltipContent = (
    <div className="space-y-1">
      <p className="font-semibold">{activeWorkspace.name}</p>
      <p className="text-xs text-muted-foreground">
        {typeof dbPath === "string" ? dbPath : "Unknown path"}
      </p>
      <p className="text-xs text-muted-foreground">
        Read-only mode (safe browsing)
      </p>
    </div>
  );

  return (
    <div className="flex items-center gap-2">
      <Tooltip content={tooltipContent}>
        <div className="flex items-center gap-2">
          <Badge variant="success">
            <Database className="mr-1 h-3 w-3" />
            Connected
          </Badge>
          <Shield className="h-4 w-4 text-muted-foreground" />
        </div>
      </Tooltip>

      <Button size="sm" variant="ghost" onClick={() => disconnect()}>
        <Power className="h-4 w-4" />
      </Button>
    </div>
  );
}
