import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { DatabaseChatPanel } from "@/components/DatabaseChatPanel";
import { TableDetailPanel } from "@/components/TableDetailPanel";
import { WorkspaceTabs } from "@/components/WorkspaceTabs";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createFileRoute("/workspace/$id")({
  component: WorkspacePage,
});

function WorkspacePage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const connectionStatus = useWorkspaceStore((state) => state.connectionStatus);
  const selectedTableName = useSchemaStore((state) => state.selectedTableName);
  const loadSchema = useSchemaStore((state) => state.loadSchema);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  useEffect(() => {
    if (!activeWorkspace || activeWorkspace.id !== id) {
      navigate({ to: "/" });
      return;
    }

    if (connectionStatus === "connected") {
      loadSchema(id).catch((err) =>
        console.error("Failed to load schema:", err)
      );
    }
  }, [id, activeWorkspace, connectionStatus, navigate]);

  if (!activeWorkspace || activeWorkspace.id !== id) {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">Workspace not found</p>
      </div>
    );
  }

  if (connectionStatus === "connecting") {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">Connecting to database...</p>
      </div>
    );
  }

  if (connectionStatus === "disconnected") {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">Database disconnected</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex h-full gap-4">
        {/* Left Panel: Tabs for Chat History, Schema, Insights */}
        <div className="w-80 shrink-0 overflow-hidden rounded-lg border border-border">
          <WorkspaceTabs />
        </div>
        
        {/* Main Content */}
        <div className="flex-1 overflow-auto rounded-lg border border-border bg-card">
          {selectedTableName ? (
            <TableDetailPanel />
          ) : (
            <div className="flex h-full items-center justify-center p-12">
              <p className="text-muted-foreground">
                Select a table from the schema tree
              </p>
            </div>
          )}
        </div>
      </div>
      {/* Database-level AI Chat */}
      <DatabaseChatPanel />
    </>
  );
}
