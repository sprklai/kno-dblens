import { Outlet, createRootRoute } from "@tanstack/react-router";
import { useEffect } from "react";

import { ConnectionStatus } from "@/components/ConnectionStatus";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import { Sidebar } from "@/components/ui/sidebar";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  const loadWorkspaces = useWorkspaceStore((state) => state.loadWorkspaces);

  useEffect(() => {
    // Load workspaces on mount
    loadWorkspaces();
  }, [loadWorkspaces]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex flex-1 flex-col overflow-hidden">
        <div
          data-tauri-drag-region
          className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4"
        >
          <WorkspaceSwitcher />
          <ConnectionStatus />
        </div>
        <div className="flex-1 overflow-auto p-4 pt-6 md:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
