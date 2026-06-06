import { useState } from "react";

import type { Workspace } from "@/types/workspace";

import { ConnectionDialogV2 } from "@/components/ConnectionDialogV2";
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Check,
  ChevronDown,
  getDatabaseIcon,
  Pencil,
  Plus,
  Trash2,
} from "@/lib/icons";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { DatabaseType } from "@/types/database-registry";

export function WorkspaceSwitcherSimple() {
  const { workspaces, activeWorkspaceId, switchWorkspace, deleteWorkspace } =
    useWorkspaceStore();
  const [showConnectionDialog, setShowConnectionDialog] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState<Workspace | null>(
    null
  );
  const [workspaceToDelete, setWorkspaceToDelete] = useState<string | null>(
    null
  );

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  const handleDeleteWorkspace = async () => {
    if (workspaceToDelete) {
      try {
        await deleteWorkspace(workspaceToDelete);
        setWorkspaceToDelete(null);
      } catch (error) {
        console.error("Failed to delete workspace:", error);
      }
    }
  };

  // Get database-type-specific icon for active workspace
  const ActiveDbIcon = activeWorkspace
    ? getDatabaseIcon(activeWorkspace.database_type as DatabaseType)
    : getDatabaseIcon(DatabaseType.SQLite);

  if (workspaces.length === 0) {
    return (
      <>
        <Button variant="outline" onClick={() => setShowConnectionDialog(true)}>
          <Plus className="h-4 w-4" />
          New Database Connection
        </Button>
        <ConnectionDialogV2
          open={showConnectionDialog}
          onOpenChange={setShowConnectionDialog}
        />
      </>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="gap-2" variant="outline">
            <ActiveDbIcon className="h-4 w-4" />
            <span className="max-w-[200px] truncate">
              {activeWorkspace?.name || "Select Workspace"}
            </span>
            <ChevronDown className="h-4 w-4 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[250px]">
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          <DropdownMenuSeparator />

          {workspaces.map((workspace) => {
            const WorkspaceDbIcon = getDatabaseIcon(
              workspace.database_type as DatabaseType
            );
            return (
              <DropdownMenuItem
                className="flex items-center justify-between"
                key={workspace.id}
                onClick={() => switchWorkspace(workspace.id)}
              >
                <div className="flex items-center gap-2">
                  {workspace.id === activeWorkspaceId ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <WorkspaceDbIcon className="h-4 w-4 text-muted-foreground" />
                  )}
                  <div className="flex flex-col">
                    <span className="font-medium">{workspace.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(workspace.last_accessed).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingWorkspace(workspace);
                      setShowConnectionDialog(true);
                    }}
                    title="Edit connection"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setWorkspaceToDelete(workspace.id);
                    }}
                    title="Delete workspace"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </DropdownMenuItem>
            );
          })}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              setShowConnectionDialog(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Database Connection
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={workspaceToDelete !== null}
        onOpenChange={(open) => !open && setWorkspaceToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Workspace?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this workspace and all associated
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

      <ConnectionDialogV2
        open={showConnectionDialog}
        onOpenChange={(open) => {
          setShowConnectionDialog(open);
          if (!open) {
            setEditingWorkspace(null);
          }
        }}
        workspace={editingWorkspace ?? undefined}
      />
    </>
  );
}
