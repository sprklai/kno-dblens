import { Info } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";

import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { HELP_CONTENT } from "@/lib/help-content";

interface OnboardingDialogProps {
    type: "welcome" | "schemaExplorer" | "firstConnection";
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
}

export function OnboardingDialog({
    type,
    open: controlledOpen,
    onOpenChange,
}: OnboardingDialogProps) {
    const [internalOpen, setInternalOpen] = useState(false);

    const isControlled = controlledOpen !== undefined;
    const open = isControlled ? controlledOpen : internalOpen;
    const setOpen = isControlled ? onOpenChange : setInternalOpen;

    const content = HELP_CONTENT.onboarding[type];
    const titles = {
        welcome: "Welcome to DBLens",
        schemaExplorer: "Schema Explorer Guide",
        firstConnection: "Connect Your Database",
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Info className="h-5 w-5" />
                        {titles[type]}
                    </DialogTitle>
                    <DialogDescription>
                        Learn how to make the most of DBLens
                    </DialogDescription>
                </DialogHeader>
                <div className="prose prose-sm dark:prose-invert max-w-none">
                    <ReactMarkdown>{content}</ReactMarkdown>
                </div>
                <div className="flex justify-end mt-4">
                    <Button onClick={() => setOpen?.(false)}>Got it!</Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// Hook to trigger onboarding dialogs
export function useOnboarding() {
    const [dialogType, setDialogType] = useState<
        "welcome" | "schemaExplorer" | "firstConnection" | null
    >(null);

    const showWelcome = () => setDialogType("welcome");
    const showSchemaExplorer = () => setDialogType("schemaExplorer");
    const showFirstConnection = () => setDialogType("firstConnection");
    const close = () => setDialogType(null);

    return {
        dialogType,
        showWelcome,
        showSchemaExplorer,
        showFirstConnection,
        close,
        isOpen: dialogType !== null,
    };
}
