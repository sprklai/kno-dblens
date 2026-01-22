import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { OnboardingDashboard } from "@/components/OnboardingDashboard";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createFileRoute("/workspace/$id/onboarding")({
  component: OnboardingPage,
});

function OnboardingPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const connectionStatus = useWorkspaceStore((state) => state.connectionStatus);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  useEffect(() => {
    if (!activeWorkspace || activeWorkspace.id !== id) {
      navigate({ to: "/" });
      return;
    }
  }, [id, activeWorkspace, navigate]);

  if (!activeWorkspace || activeWorkspace.id !== id) {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">Workspace not found</p>
      </div>
    );
  }

  if (connectionStatus !== "connected") {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">Database not connected</p>
      </div>
    );
  }

  return <OnboardingDashboard workspaceId={id} />;
}
