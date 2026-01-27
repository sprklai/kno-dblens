import { useNavigate } from "@tanstack/react-router";
import {
  Check,
  Database,
  MoreHorizontal,
  Pencil,
  Plus,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { Workspace } from "@/types/workspace";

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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HoverCard } from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import { SidebarHeader } from "@/components/ui/sidebar/sidebar-header";
import { SidebarMobile } from "@/components/ui/sidebar/sidebar-mobile";
import { SidebarNav } from "@/components/ui/sidebar/sidebar-nav";
import { SidebarSkeleton } from "@/components/ui/sidebar/sidebar-skeleton";
import { SIDEBAR_BOTTOM_ITEMS } from "@/constants/sidebar";
import { useAsyncAction } from "@/hooks/use-async-action";
import { updateSettings } from "@/lib/tauri/settings";
import { cn } from "@/lib/utils";
import { useSettings } from "@/stores/settings";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function Sidebar() {
  const settings = useSettings((state) => state.settings);
  const isLoading = useSettings((state) => state.isLoading);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const deleteWorkspace = useWorkspaceStore((state) => state.deleteWorkspace);
  const renameWorkspace = useWorkspaceStore((state) => state.renameWorkspace);

  const [expanded, setExpanded] = useState(true);
  const [showConnectionDialog, setShowConnectionDialog] = useState(false);
  const [showEditConnectionDialog, setShowEditConnectionDialog] =
    useState(false);
  const [workspaceToEdit, setWorkspaceToEdit] = useState<string | null>(null);
  const [workspaceToDelete, setWorkspaceToDelete] = useState<string | null>(
    null
  );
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
        topItems={[]}
        bottomItems={SIDEBAR_BOTTOM_ITEMS}
      />

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden h-screen flex-col border-r border-sidebar-border bg-sidebar shadow-sm transition-all duration-300 md:flex",
          expanded ? "md:w-64" : "md:w-16"
        )}
      >
        <SidebarHeader expanded={expanded} onToggle={toggleExpanded} />

        {/* Databases Section - at the top */}
        <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-4">
          {expanded && (
            <div className="mb-3 flex items-center justify-between px-3 py-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/80">
                Databases
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 w-6 rounded-md p-0 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                onClick={() => setShowConnectionDialog(true)}
                title="Add database"
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
          {!expanded && (
            <div className="mb-2 flex justify-center">
              <Button
                size="sm"
                variant="ghost"
                className="h-8 w-8 rounded-md p-0 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                onClick={() => setShowConnectionDialog(true)}
                title="Add database"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          )}
          <div className="space-y-1.5">
            {workspaces.map((workspace) => (
              <DatabaseItem
                key={workspace.id}
                workspace={workspace}
                isActive={workspace.id === activeWorkspaceId}
                expanded={expanded}
                onDelete={() => setWorkspaceToDelete(workspace.id)}
                onRename={(newName) => {
                  renameWorkspace(workspace.id, newName).catch((error) =>
                    console.error("Failed to rename workspace:", error)
                  );
                }}
                onEdit={() => {
                  setWorkspaceToEdit(workspace.id);
                  // Small delay to ensure state is updated before opening dialog
                  setTimeout(() => setShowEditConnectionDialog(true), 0);
                }}
              />
            ))}
          </div>
        </div>

        <div className="border-t border-sidebar-border/50" />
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
              This will permanently delete this database connection and all
              associated data. This action cannot be undone.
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

      {/* Edit Connection Dialog */}
      {workspaceToEdit &&
        workspaces.find((ws) => ws.id === workspaceToEdit) && (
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

interface DatabaseItemProps {
  workspace: Workspace;
  isActive: boolean;
  expanded: boolean;
  onDelete: () => void;
  onRename: (newName: string) => void;
  onEdit: () => void;
}

function DatabaseItem({
  workspace,
  isActive,
  expanded,
  onDelete,
  onRename,
  onEdit,
}: DatabaseItemProps) {
  const switchWorkspace = useWorkspaceStore((state) => state.switchWorkspace);
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState("");

  const handleStartEdit = () => {
    setEditedName(workspace.name);
    setIsEditing(true);
  };

  const handleSaveEdit = () => {
    if (editedName.trim() && editedName !== workspace.name) {
      onRename(editedName.trim());
    }
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditedName("");
  };

  const handleClick = () => {
    switchWorkspace(workspace.id);
    navigate({ to: "/workspace/$id", params: { id: workspace.id } });
  };

  return (
    <div
      className={cn(
        "group relative flex items-center gap-2 rounded-lg transition-all duration-200",
        expanded ? "justify-between" : "justify-center",
        isActive && "ring-1 ring-sidebar-accent/50"
      )}
    >
      {isEditing && expanded ? (
        <div className="flex flex-1 items-center gap-2 px-2">
          <Input
            value={editedName}
            onChange={(e) => setEditedName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSaveEdit();
              if (e.key === "Escape") handleCancelEdit();
            }}
            className="h-8 text-sm"
            autoFocus
            onClick={(e) => e.stopPropagation()}
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={(e) => {
              e.stopPropagation();
              handleSaveEdit();
            }}
          >
            <Check className="h-3.5 w-3.5 text-green-600" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={(e) => {
              e.stopPropagation();
              handleCancelEdit();
            }}
          >
            <X className="h-3.5 w-3.5 text-red-600" />
          </Button>
        </div>
      ) : (
        <>
          {expanded ? (
            <Button
              variant="ghost"
              className={cn(
                "flex-1 justify-start gap-3 text-sidebar-foreground transition-all duration-200 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                "h-11 px-3",
                isActive &&
                  "bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-sm"
              )}
              onClick={handleClick}
            >
              <Database
                className={cn(
                  "h-5 w-5 shrink-0 transition-transform duration-200",
                  isActive && "scale-110"
                )}
              />
              <span className="truncate text-sm font-medium">
                {workspace.name}
              </span>
            </Button>
          ) : (
            <HoverCard
              content={<div className="font-medium">{workspace.name}</div>}
              side="right"
              align="start"
            >
              <Button
                variant="ghost"
                className={cn(
                  "flex-1 justify-center text-sidebar-foreground transition-all duration-200 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  "h-11 w-11 px-0",
                  isActive &&
                    "bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-sm"
                )}
                onClick={handleClick}
              >
                <Database
                  className={cn(
                    "h-5 w-5 shrink-0 transition-transform duration-200",
                    isActive && "scale-110"
                  )}
                />
              </Button>
            </HoverCard>
          )}
        </>
      )}

      {expanded && !isEditing && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 rounded-md p-0 opacity-0 transition-all duration-200 hover:bg-sidebar-accent/50 group-hover:opacity-100"
              onClick={(e) => e.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                handleStartEdit();
              }}
            >
              <Pencil className="mr-2 h-4 w-4" />
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
            >
              <Settings className="mr-2 h-4 w-4" />
              Edit Connection
            </DropdownMenuItem>
            <DropdownMenuItem
              className="cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive"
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
