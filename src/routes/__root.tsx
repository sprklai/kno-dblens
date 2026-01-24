import { Outlet, createRootRoute, useLocation } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { Component, ErrorInfo, ReactNode, useEffect, useState } from "react";

import { ConnectionStatus } from "@/components/ConnectionStatus";
import { SettingsDialog } from "@/components/SettingsDialog";
import { Button } from "@/components/ui/button";
import { Sidebar } from "@/components/ui/sidebar";
import { WorkspaceSwitcherSimple } from "@/components/WorkspaceSwitcherSimple";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createRootRoute({
  component: RootLayout,
});

// Error boundary
class WorkspaceErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode; fallback: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Component error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      console.error("Error boundary triggered:", this.state.error);
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function WorkspaceHeader() {
  const location = useLocation();
  const loadWorkspaces = useWorkspaceStore((state) => state.loadWorkspaces);

  useEffect(() => {
    loadWorkspaces().catch((err) =>
      console.error("Failed to load workspaces:", err)
    );
  }, [loadWorkspaces]);

  // Don't show ConnectionStatus on the home page - it has its own connection UI
  const isHomePage = location.pathname === "/";

  return (
    <div className="flex items-center gap-4">
      <WorkspaceErrorBoundary
        fallback={
          <div className="text-sm text-muted-foreground">
            Switcher unavailable
          </div>
        }
      >
        <WorkspaceSwitcherSimple />
      </WorkspaceErrorBoundary>

      {!isHomePage && (
        <WorkspaceErrorBoundary
          fallback={
            <div className="text-sm text-muted-foreground">
              Status unavailable
            </div>
          }
        >
          <ConnectionStatus />
        </WorkspaceErrorBoundary>
      )}
    </div>
  );
}

function RootLayout() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex flex-1 flex-col overflow-hidden">
        <div
          data-tauri-drag-region
          className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4"
        >
          <div className="text-sm font-medium">DBLens</div>
          <div className="flex items-center gap-2">
            <WorkspaceHeader />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSettingsOpen(true)}
              title="Settings"
            >
              <Settings className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4 pt-6 md:p-6">
          <Outlet />
        </div>
      </main>

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        workspaceId={activeWorkspaceId}
      />
    </div>
  );
}
