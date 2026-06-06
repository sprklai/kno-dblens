import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { ConnectionDialogV2 } from "@/components/ConnectionDialogV2";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const connectionStatus = useWorkspaceStore((state) => state.connectionStatus);
  const [showConnectionDialog, setShowConnectionDialog] = useState(false);

  useEffect(() => {
    if (activeWorkspaceId && connectionStatus === "connected") {
      navigate({ to: "/workspace/$id", params: { id: activeWorkspaceId } });
    }
  }, [activeWorkspaceId, connectionStatus, navigate]);

  const handleNewConnection = () => {
    setShowConnectionDialog(true);
  };

  return (
    <div className="flex h-full items-center justify-center">
      <div className="max-w-md text-center">
        <h1 className="text-3xl font-bold">{t("home.welcome")}</h1>
        <p className="mt-4 text-muted-foreground">{t("home.description")}</p>

        {workspaces.length === 0 ? (
          <div className="mt-8">
            <Button size="lg" onClick={handleNewConnection}>
              {t("home.connectDatabase")}
            </Button>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("home.workspaceCount", { count: workspaces.length })}
            </p>
            <Button variant="outline" onClick={handleNewConnection}>
              {t("home.newConnection")}
            </Button>
          </div>
        )}

        {showConnectionDialog && (
          <ConnectionDialogV2
            open={showConnectionDialog}
            onOpenChange={setShowConnectionDialog}
          />
        )}
      </div>
    </div>
  );
}
