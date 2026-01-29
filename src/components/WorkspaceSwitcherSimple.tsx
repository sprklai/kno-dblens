import {
  Check,
  ChevronDown,
  Database,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";

import { ConnectionDialogSimple } from "@/components/ConnectionDialogSimple";
import { EditConnectionDialog } from "@/components/EditConnectionDialog";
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
import { useWorkspaceStore } from "@/stores/workspace-store";

export function WorkspaceSwitcherSimple() {
  const { workspaces, activeWorkspaceId, switchWorkspace, deleteWorkspace } =
    useWorkspaceStore();
  const [showConnectionDialog, setShowConnectionDialog] = useState(false);
  const [showEditConnectionDialog, setShowEditConnectionDialog] =
    useState(false);
  const [workspaceToEdit, setWorkspaceToEdit] = useState<string | null>(null);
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

  if (workspaces.length === 0) {
    return (
      <>
        <Button variant="outline" onClick={() => setShowConnectionDialog(true)}>
          <Plus className="h-4 w-4" />
          New Connection
        </Button>
        <ConnectionDialogSimple
          open={showConnectionDialog}
          onOpenChange={setShowConnectionDialog}
        />
      </>
    );

    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="gap-2" variant="outline">
              <Database className="h-4 w-4" />
              <span className="max-w-[200px] truncate">
                {activeWorkspace?.name || "Select Workspace"}
              </span>
              <ChevronDown className="h-4 w-4 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[250px]">
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
            <DropdownMenuSeparator />

            {workspaces.map((workspace) => (
              <DropdownMenuItem
                className="flex items-center justify-between"
                key={workspace.id}
                onClick={() => switchWorkspace(workspace.id)}
              >
                <div className="flex items-center gap-2">
                  {workspace.id === activeWorkspaceId && (
                    <Check className="h-4 w-4" />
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
                      setWorkspaceToEdit(workspace.id);
                      setShowEditConnectionDialog(true);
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
            ))}

            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                setShowConnectionDialog(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Connection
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

        <ConnectionDialogSimple
          open={showConnectionDialog}
          onOpenChange={setShowConnectionDialog}
        />

        {workspaceToEdit && activeWorkspace && (
          <EditConnectionDialog
            open={showEditConnectionDialog}
            onOpenChange={(open) => {
              setShowEditConnectionDialog(open);
              if (!open) {
                setWorkspaceToEdit(null);
              }
            }}
            workspace={workspaces.find((ws) => ws.id === workspaceToEdit)!}
          />
        )}
      </>
    );
  }
}
