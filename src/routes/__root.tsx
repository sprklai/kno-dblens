import { Outlet, createRootRoute } from "@tanstack/react-router";
import { Component, ErrorInfo, ReactNode, useEffect } from "react";

import { Sidebar } from "@/components/ui/sidebar";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createRootRoute({
  component: RootLayout,
});

// Error boundary for workspace components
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
    console.error("Workspace component error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      console.error("Rendering fallback due to error:", this.state.error);
      return this.props.fallback;
    }

    return this.props.children;
  }
}

// Safe workspace components wrapper
function WorkspaceHeader() {
  const loadWorkspaces = useWorkspaceStore((state) => state.loadWorkspaces);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const connectionStatus = useWorkspaceStore((state) => state.connectionStatus);

  useEffect(() => {
    // Load workspaces in background
    loadWorkspaces().catch((err) => {
      console.error("Failed to load workspaces:", err);
    });
  }, [loadWorkspaces]);

  return (
    <div className="flex items-center gap-4">
      <div className="text-sm text-muted-foreground">
        {workspaces.length === 0 ? "No workspaces" : `${workspaces.length} workspace(s)`}
      </div>
      <div className="rounded-full border px-2.5 py-0.5 text-xs font-semibold">
        {connectionStatus === "connected" ? "✓ Connected" : "○ Disconnected"}
      </div>
    </div>
  );
}

function RootLayout() {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex flex-1 flex-col overflow-hidden">
        <div
          data-tauri-drag-region
          className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4"
        >
          <div className="text-sm font-medium">DBLens</div>
          <WorkspaceErrorBoundary
            fallback={<div className="text-sm text-muted-foreground">Workspace unavailable</div>}
          >
            <WorkspaceHeader />
          </WorkspaceErrorBoundary>
        </div>
        <div className="flex-1 overflow-auto p-4 pt-6 md:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
