import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWorkspaceStore } from "@/stores/workspace-store";

const connectionSchema = z.object({
    name: z.string().min(1, "Workspace name is required"),
    dbPath: z.string().min(1, "Database path is required"),
});

type ConnectionFormData = z.infer<typeof connectionSchema>;

interface ConnectionDialogSimpleProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function ConnectionDialogSimple({
    open,
    onOpenChange,
}: ConnectionDialogSimpleProps) {
    const { createWorkspace, testConnection } = useWorkspaceStore();
    const [isTestingConnection, setIsTestingConnection] = useState(false);
    const [testResult, setTestResult] = useState<{
        success: boolean;
        message: string;
    } | null>(null);

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
        watch,
        reset,
        setError,
        clearErrors,
    } = useForm<ConnectionFormData>({
        defaultValues: {
            name: "",
            dbPath: "",
        },
    });

    const dbPath = watch("dbPath");

    const handleTestConnection = async () => {
        if (!dbPath) {
            setTestResult({
                success: false,
                message: "Please enter a database path first",
            });
            return;
        }

        setIsTestingConnection(true);
        setTestResult(null);

        try {
            const result = await testConnection(dbPath);

            if (result.success) {
                setTestResult({
                    success: true,
                    message: `Connection successful! Found ${result.metadata?.table_count || 0} tables`,
                });
            } else {
                setTestResult({
                    success: false,
                    message: result.error || "Connection failed",
                });
            }
        } catch (error) {
            setTestResult({
                success: false,
                message: error instanceof Error ? error.message : "Connection failed",
            });
        } finally {
            setIsTestingConnection(false);
        }
    };

    const onSubmit = async (data: ConnectionFormData) => {
        clearErrors();
        const result = connectionSchema.safeParse(data);

        if (!result.success) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            result.error.issues.forEach((err: any) => {
                if (err.path[0] === "name") {
                    setError("name", { message: err.message });
                } else if (err.path[0] === "dbPath") {
                    setError("dbPath", { message: err.message });
                }
            });
            return;
        }

        try {
            await createWorkspace(data.name, data.dbPath);
            reset();
            setTestResult(null);
            onOpenChange(false);
        } catch (error) {
            console.error("Failed to create workspace:", error);
        }
    };

    const handleClose = () => {
        reset();
        setTestResult(null);
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>New Database Connection</DialogTitle>
                    <DialogDescription>
                        Connect to a SQLite database to start exploring its schema.
                    </DialogDescription>
                </DialogHeader>

                <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
                    <div className="space-y-2">
                        <Label htmlFor="name">Workspace Name</Label>
                        <Input
                            id="name"
                            placeholder="My Database"
                            {...register("name")}
                        />
                        {errors.name && (
                            <p className="text-sm text-destructive">{errors.name.message}</p>
                        )}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="dbPath">Database File Path</Label>
                        <Input
                            id="dbPath"
                            placeholder="/path/to/database.db"
                            {...register("dbPath")}
                        />
                        {errors.dbPath && (
                            <p className="text-sm text-destructive">{errors.dbPath.message}</p>
                        )}
                        <p className="text-xs text-muted-foreground">
                            Enter the full path to your SQLite database file
                        </p>
                    </div>

                    {/* Test Connection Button */}
                    <div className="flex items-center gap-2">
                        <Button
                            disabled={isTestingConnection || !dbPath}
                            type="button"
                            variant="outline"
                            onClick={handleTestConnection}
                        >
                            {isTestingConnection && (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            )}
                            Test Connection
                        </Button>

                        {testResult && (
                            <div className="flex items-center gap-2 text-sm">
                                {testResult.success ? (
                                    <>
                                        <CheckCircle2 className="h-4 w-4 text-green-600" />
                                        <span className="text-green-600">{testResult.message}</span>
                                    </>
                                ) : (
                                    <>
                                        <AlertCircle className="h-4 w-4 text-destructive" />
                                        <span className="text-destructive">{testResult.message}</span>
                                    </>
                                )}
                            </div>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleClose}
                        >
                            Cancel
                        </Button>
                        <Button disabled={isSubmitting} type="submit">
                            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Connect
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
