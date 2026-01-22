import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { ConnectionDialogSimple } from "@/components/ConnectionDialogSimple";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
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
        <h1 className="text-3xl font-bold">Welcome to DBLens</h1>
        <p className="mt-4 text-muted-foreground">
          Connect to a database to get started with AI-powered schema
          comprehension and onboarding.
        </p>

        {workspaces.length === 0 ? (
          <div className="mt-8">
            <Button size="lg" onClick={handleNewConnection}>
              Connect Database
            </Button>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            <p className="text-sm text-muted-foreground">
              You have {workspaces.length} workspace
              {workspaces.length !== 1 ? "s" : ""}. Select one from the header
              or create a new connection.
            </p>
            <Button variant="outline" onClick={handleNewConnection}>
              New Connection
            </Button>
          </div>
        )}

        {showConnectionDialog && (
          <ConnectionDialogSimple
            open={showConnectionDialog}
            onOpenChange={setShowConnectionDialog}
          />
        )}
      </div>
    </div>
  );
}
