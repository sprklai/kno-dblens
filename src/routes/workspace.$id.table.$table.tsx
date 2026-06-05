import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { TableDetailPanel } from "@/components/TableDetailPanel";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createFileRoute("/workspace/$id/table/$table")({
  component: TableDetailPage,
});

function TableDetailPage() {
  const { t } = useTranslation("workspace");
  const { id, table } = Route.useParams();
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const connectionStatus = useWorkspaceStore((state) => state.connectionStatus);
  const selectTable = useSchemaStore((state) => state.selectTable);
  const loadSchema = useSchemaStore((state) => state.loadSchema);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  useEffect(() => {
    if (!activeWorkspace || activeWorkspace.id !== id) {
      navigate({ to: "/" });
      return;
    }

    if (connectionStatus === "connected") {
      loadSchema(id)
        .then(() => selectTable(table, id))
        .catch((err) => console.error("Failed to load schema:", err));
    }
  }, [
    id,
    table,
    activeWorkspace,
    connectionStatus,
    loadSchema,
    selectTable,
    navigate,
  ]);

  if (!activeWorkspace || activeWorkspace.id !== id) {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">
          {t("messages.workspaceNotFound")}
        </p>
      </div>
    );
  }

  if (connectionStatus !== "connected") {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">
          {t("messages.databaseNotConnected")}
        </p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto rounded-lg border border-border bg-card">
      <TableDetailPanel />
    </div>
  );
}
