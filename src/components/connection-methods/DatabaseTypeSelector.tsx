import { Database, HardDrive } from "lucide-react";
import { type ReactNode } from "react";

import type { DatabaseType } from "@/types/database-registry";

import { Button } from "@/components/ui/button";
import { DATABASE_REGISTRY } from "@/types/database-registry";

interface DatabaseTypeOption {
  id: DatabaseType;
  displayName: string;
  description: string;
  icon: ReactNode;
  connectionMode: "file" | "network";
}

interface DatabaseTypeSelectorProps {
  selectedType: DatabaseType;
  onTypeChange: (type: DatabaseType) => void;
  disabled?: boolean;
}

/**
 * Database type selector that shows all available databases from the registry.
 *
 * This component is fully data-driven - adding a new database type requires only
 * adding metadata to DATABASE_REGISTRY, with no UI code changes.
 */
export function DatabaseTypeSelector({
  selectedType,
  onTypeChange,
  disabled = false,
}: DatabaseTypeSelectorProps) {
  // Get all database types from registry
  const databaseTypes: DatabaseTypeOption[] = Object.values(
    DATABASE_REGISTRY
  ).map((metadata) => ({
    id: metadata.id,
    displayName: metadata.displayName,
    description: metadata.description,
    icon:
      metadata.connectionMode === "file" ? (
        <HardDrive className="h-6 w-6" />
      ) : (
        <Database className="h-6 w-6" />
      ),
    connectionMode: metadata.connectionMode,
  }));

  console.log("DatabaseTypeSelector render:", { databaseTypes, selectedType });

  return (
    <div className="space-y-3">
      <label className="text-sm font-medium">Database Type</label>
      <div className="grid gap-3 sm:grid-cols-2">
        {databaseTypes.map((dbType) => (
          <Button
            key={dbType.id}
            variant={selectedType === dbType.id ? "default" : "outline"}
            className="h-auto justify-start px-4 py-3 text-left"
            disabled={disabled}
            onClick={() => onTypeChange(dbType.id)}
            type="button"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 text-muted-foreground">{dbType.icon}</div>
              <div>
                <div className="font-medium">{dbType.displayName}</div>
                <div className="text-xs text-muted-foreground">
                  {dbType.description}
                </div>
              </div>
            </div>
          </Button>
        ))}
      </div>
    </div>
  );
}
