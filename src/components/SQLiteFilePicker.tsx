import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SQLiteFilePickerProps {
    value: string;
    onChange: (value: string) => void;
    error?: string;
    disabled?: boolean;
}

const RECENT_FILES_KEY = "dblens_recent_files";
const MAX_RECENT_FILES = 10;

export function SQLiteFilePicker({
    value,
    onChange,
    error,
    disabled,
}: SQLiteFilePickerProps) {
    const [recentFiles, setRecentFiles] = useState<string[]>([]);
    const [showRecent, setShowRecent] = useState(false);

    useEffect(() => {
        // Load recent files from localStorage
        const stored = localStorage.getItem(RECENT_FILES_KEY);
        if (stored) {
            try {
                setRecentFiles(JSON.parse(stored));
            } catch {
                // Ignore parse errors
            }
        }
    }, []);

    const addToRecent = (path: string) => {
        const updated = [path, ...recentFiles.filter((f) => f !== path)].slice(
            0,
            MAX_RECENT_FILES
        );
        setRecentFiles(updated);
        localStorage.setItem(RECENT_FILES_KEY, JSON.stringify(updated));
    };

    const handleBrowse = async () => {
        try {
            const selected = await open({
                multiple: false,
                filters: [
                    {
                        name: "SQLite Database",
                        extensions: ["db", "sqlite", "sqlite3"],
                    },
                ],
            });

            if (selected && typeof selected === "string") {
                onChange(selected);
                addToRecent(selected);
            }
        } catch (error) {
            console.error("Failed to open file dialog:", error);
        }
    };

    const handleClear = () => {
        onChange("");
        setShowRecent(false);
    };

    const handleSelectRecent = (path: string) => {
        onChange(path);
        setShowRecent(false);
    };

    return (
        <div className="relative space-y-2">
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Input
                        className={cn(error && "border-destructive")}
                        disabled={disabled}
                        placeholder="/path/to/database.db"
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        onFocus={() => setShowRecent(true)}
                    />
                    {value && (
                        <button
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none"
                            disabled={disabled}
                            type="button"
                            onClick={handleClear}
                        >
                            <X className="h-4 w-4" />
                            <span className="sr-only">Clear</span>
                        </button>
                    )}
                </div>
                <Button
                    disabled={disabled}
                    size="default"
                    type="button"
                    variant="outline"
                    onClick={handleBrowse}
                >
                    <FolderOpen className="h-4 w-4" />
                    Browse
                </Button>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            {/* Recent files dropdown */}
            {showRecent && recentFiles.length > 0 && !disabled && (
                <div className="absolute z-10 mt-1 w-full rounded-md border bg-popover p-1 shadow-md">
                    <div className="px-2 py-1.5 text-sm font-semibold text-muted-foreground">
                        Recent Files
                    </div>
                    {recentFiles.map((file) => (
                        <button
                            className="w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                            key={file}
                            type="button"
                            onClick={() => handleSelectRecent(file)}
                        >
                            <div className="truncate">{file}</div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
