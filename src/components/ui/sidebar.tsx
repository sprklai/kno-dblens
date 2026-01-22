import { Database, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { ConnectionDialogSimple } from "@/components/ConnectionDialogSimple";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarHeader } from "@/components/ui/sidebar/sidebar-header";
import { SidebarMobile } from "@/components/ui/sidebar/sidebar-mobile";
import { SidebarNav } from "@/components/ui/sidebar/sidebar-nav";
import { SidebarSkeleton } from "@/components/ui/sidebar/sidebar-skeleton";
import { SIDEBAR_BOTTOM_ITEMS, SIDEBAR_TOP_ITEMS } from "@/constants/sidebar";
import { useAsyncAction } from "@/hooks/use-async-action";
import { updateSettings } from "@/lib/tauri/settings";
import { cn } from "@/lib/utils";
import { useSettings } from "@/stores/settings";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function Sidebar() {
  const settings = useSettings((state) => state.settings);
  const isLoading = useSettings((state) => state.isLoading);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const deleteWorkspace = useWorkspaceStore((state) => state.deleteWorkspace);

  const [expanded, setExpanded] = useState(true);
  const [showConnectionDialog, setShowConnectionDialog] = useState(false);
  const [workspaceToDelete, setWorkspaceToDelete] = useState<string | null>(null);
  const [withSaving] = useAsyncAction();

  useEffect(() => {
    if (settings) {
      setExpanded(settings.sidebarExpanded);
    }
  }, [settings]);

  const toggleExpanded = useCallback(async () => {
    const previousExpanded = expanded;
    const newExpanded = !expanded;
    setExpanded(newExpanded);

    await withSaving(
      async () => {
        await updateSettings({ sidebarExpanded: newExpanded });
      },
      {
        onError: () => setExpanded(previousExpanded),
        errorMessage: "Failed to persist sidebar state",
      }
    );
  }, [expanded, withSaving]);

  const handleDeleteWorkspace = useCallback(async () => {
    if (workspaceToDelete) {
      try {
        await deleteWorkspace(workspaceToDelete);
        setWorkspaceToDelete(null);
      } catch (error) {
        console.error("Failed to delete workspace:", error);
      }
    }
  }, [workspaceToDelete, deleteWorkspace]);

  if (isLoading) {
    return <SidebarSkeleton />;
  }

  return (
    <>
      {/* Mobile sidebar */}
      <SidebarMobile
        expanded={expanded}
        onToggle={toggleExpanded}
        topItems={SIDEBAR_TOP_ITEMS}
        bottomItems={SIDEBAR_BOTTOM_ITEMS}
      />

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden h-screen flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300 md:flex",
          expanded ? "md:w-64" : "md:w-16"
        )}
      >
        <SidebarHeader expanded={expanded} onToggle={toggleExpanded} />
        <SidebarNav items={SIDEBAR_TOP_ITEMS} expanded={expanded} />
        
        {/* Databases Section */}
        <div className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-2">
          {expanded && (
            <div className="mb-1 flex items-center justify-between px-3">
              <span className="text-xs font-semibold text-muted-foreground">
                Databases
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-5 w-5 p-0"
                onClick={() => setShowConnectionDialog(true)}
                title="Add database"
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
          {workspaces.map((workspace) => (
            <DatabaseItem
              key={workspace.id}
              workspace={workspace}
              isActive={workspace.id === activeWorkspaceId}
              expanded={expanded}
              onDelete={() => setWorkspaceToDelete(workspace.id)}
            />
          ))}
        </div>
        
        <SidebarNav
          items={SIDEBAR_BOTTOM_ITEMS}
          expanded={expanded}
          variant="bottom"
        />
      </aside>

      {/* Add Database Dialog */}
      <ConnectionDialogSimple
        open={showConnectionDialog}
        onOpenChange={setShowConnectionDialog}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={workspaceToDelete !== null}
        onOpenChange={(open) => !open && setWorkspaceToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Database?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this database connection and all associated
              data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteWorkspace}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface DatabaseItemProps {
  workspace: { id: string; name: string };
  isActive: boolean;
  expanded: boolean;
  onDelete: () => void;
}

function DatabaseItem({ workspace, isActive, expanded, onDelete }: DatabaseItemProps) {
  const switchWorkspace = useWorkspaceStore((state) => state.switchWorkspace);

  return (
    <div
      className={cn(
        "group flex items-center gap-2 rounded-md transition-colors",
        expanded ? "justify-between" : "justify-center"
      )}
    >
      <Button
        variant="ghost"
        className={cn(
          "flex-1 justify-start gap-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          expanded ? "h-10 px-3" : "h-10 w-10 px-0",
          isActive && "bg-sidebar-accent text-sidebar-accent-foreground"
        )}
        onClick={() => switchWorkspace(workspace.id)}
      >
        <Database className="h-5 w-5 shrink-0" />
        {expanded && <span className="truncate text-sm">{workspace.name}</span>}
      </Button>
      
      {expanded && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100"
              onClick={(e) => e.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
