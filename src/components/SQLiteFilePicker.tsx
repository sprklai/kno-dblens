import { FolderOpen, X } from "lucide-react";
import { useState } from "react";

import { FileBrowserDialog } from "@/components/FileBrowserDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SQLiteFilePickerProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
}

export function SQLiteFilePicker({
  value,
  onChange,
  error,
  disabled,
}: SQLiteFilePickerProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const handleFileSelect = (path: string) => {
    onChange(path);
  };

  const handleClear = () => {
    onChange("");
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            className={cn(error && "border-destructive")}
            disabled={disabled}
            placeholder="/path/to/database.db"
            value={value}
            onChange={(e) => onChange(e.target.value)}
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
          onClick={() => setIsDialogOpen(true)}
        >
          <FolderOpen className="h-4 w-4" />
          Browse
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <FileBrowserDialog
        description="Browse to select a SQLite database file (.db, .sqlite, .sqlite3)"
        extensions={["db", "sqlite", "sqlite3"]}
        open={isDialogOpen}
        title="Select SQLite Database"
        onOpenChange={setIsDialogOpen}
        onSelect={handleFileSelect}
      />
    </div>
  );
}
