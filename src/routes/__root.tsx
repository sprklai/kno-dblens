import { Outlet, createRootRoute, useLocation } from "@tanstack/react-router";
import { Component, ErrorInfo, ReactNode, useEffect } from "react";

import { ConnectionStatus } from "@/components/ConnectionStatus";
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
  const { workspaces, activeWorkspaceId } = useWorkspaceStore();

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex flex-1 flex-col overflow-hidden">
        <div
          data-tauri-drag-region
          className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4"
        >
          <div className="text-xl font-bold">
            {activeWorkspace?.name || "No Database"}
          </div>
          <div className="flex items-center gap-2">
            <WorkspaceHeader />
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4 pt-6 md:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
