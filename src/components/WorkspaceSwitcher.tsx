import { Check, ChevronDown, Database, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { ConnectionDialog } from "@/components/ConnectionDialog";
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

export function WorkspaceSwitcher() {
    const { workspaces, activeWorkspaceId, switchWorkspace, deleteWorkspace } =
        useWorkspaceStore();
    const [showConnectionDialog, setShowConnectionDialog] = useState(false);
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
                <ConnectionDialog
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
                            <button
                                className="rounded-sm p-1 hover:bg-destructive/10"
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setWorkspaceToDelete(workspace.id);
                                }}
                            >
                                <Trash2 className="h-4 w-4 text-destructive" />
                            </button>
                        </DropdownMenuItem>
                    ))}

                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setShowConnectionDialog(true)}>
                        <Plus className="h-4 w-4" />
                        New Connection
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <ConnectionDialog
                open={showConnectionDialog}
                onOpenChange={setShowConnectionDialog}
            />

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
        </>
    );
}
