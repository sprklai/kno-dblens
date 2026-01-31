/**
 * Database Selector
 *
 * A command palette-style selector for choosing database types.
 * Displays databases grouped by category with "Coming Soon" badges
 * for unimplemented databases.
 */

import { useState } from "react";

import {
  DatabaseSelector as DatabaseSelectorCommand,
  DatabaseSelectorContent,
  DatabaseSelectorDescription,
  DatabaseSelectorDialog,
  DatabaseSelectorEmpty,
  DatabaseSelectorGroup,
  DatabaseSelectorInput,
  DatabaseSelectorItem,
  DatabaseSelectorList,
  DatabaseSelectorLogo,
  DatabaseSelectorName,
  DatabaseSelectorTrigger,
} from "@/components/ai-elements/database-selector";
import { Button } from "@/components/ui/button";
import { Check, ChevronDown } from "@/lib/icons";
import {
  DATABASE_CATEGORY_REGISTRY,
  DATABASE_REGISTRY,
  type DatabaseType,
  getDatabasesByCategory,
  getSortedCategories,
} from "@/types/database-registry";

interface DatabaseSelectorProps {
  selectedType: DatabaseType | null;
  onTypeChange: (type: DatabaseType) => void;
  disabled?: boolean;
  showComingSoon?: boolean;
}

/**
 * Database selector component using command palette pattern.
 *
 * Features:
 * - Grouped by category (Local, PostgreSQL, MySQL)
 * - Searchable
 * - "Coming Soon" badge for unimplemented databases
 * - Keyboard navigation support
 */
export function DatabaseSelector({
  selectedType,
  onTypeChange,
  disabled = false,
  showComingSoon = true,
}: DatabaseSelectorProps) {
  const [open, setOpen] = useState(false);

  const handleSelect = (dbType: DatabaseType) => {
    const metadata = DATABASE_REGISTRY[dbType];
    if (metadata.status === "coming-soon") return;

    onTypeChange(dbType);
    setOpen(false);
  };

  const categories = getSortedCategories();
  const selectedMetadata = selectedType
    ? DATABASE_REGISTRY[selectedType]
    : null;

  return (
    <div className="space-y-2">
      <DatabaseSelectorDialog open={open} onOpenChange={setOpen}>
        <DatabaseSelectorTrigger asChild>
          <Button
            variant="outline"
            className="w-full justify-between h-auto py-3"
            disabled={disabled}
            type="button"
          >
            {selectedMetadata ? (
              <div className="flex items-center gap-3">
                <DatabaseSelectorLogo
                  databaseType={selectedType ?? undefined}
                  connectionMode={selectedMetadata.connectionMode}
                />
                <div className="flex flex-col items-start">
                  <span className="font-medium">
                    {selectedMetadata.displayName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {selectedMetadata.description}
                  </span>
                </div>
              </div>
            ) : (
              <span className="text-muted-foreground">
                Select a database...
              </span>
            )}
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0 ml-2" />
          </Button>
        </DatabaseSelectorTrigger>
        <DatabaseSelectorContent>
          <DatabaseSelectorCommand>
            <DatabaseSelectorInput placeholder="Search databases..." />
            <DatabaseSelectorList>
              <DatabaseSelectorEmpty>No databases found</DatabaseSelectorEmpty>
              {categories.map((category) => {
                const categoryMeta = DATABASE_CATEGORY_REGISTRY[category];
                const databases = getDatabasesByCategory(category).filter(
                  (db) => showComingSoon || db.status === "implemented"
                );

                if (databases.length === 0) return null;

                return (
                  <DatabaseSelectorGroup
                    key={category}
                    heading={categoryMeta.displayName}
                  >
                    {databases.map((db) => {
                      const isSelected = selectedType === db.id;
                      const isComingSoon = db.status === "coming-soon";

                      return (
                        <DatabaseSelectorItem
                          key={db.id}
                          value={`${db.displayName} ${db.description}`}
                          onSelect={() => handleSelect(db.id)}
                          disabled={isComingSoon}
                          badge={isComingSoon ? "Coming Soon" : undefined}
                        >
                          <DatabaseSelectorLogo
                            databaseType={db.id}
                            connectionMode={db.connectionMode}
                          />
                          <div className="flex flex-col min-w-0">
                            <DatabaseSelectorName>
                              {db.displayName}
                            </DatabaseSelectorName>
                            <DatabaseSelectorDescription>
                              {db.description}
                            </DatabaseSelectorDescription>
                          </div>
                          {isSelected && !isComingSoon && (
                            <Check className="ml-auto h-4 w-4 text-primary shrink-0" />
                          )}
                        </DatabaseSelectorItem>
                      );
                    })}
                  </DatabaseSelectorGroup>
                );
              })}
            </DatabaseSelectorList>
          </DatabaseSelectorCommand>
        </DatabaseSelectorContent>
      </DatabaseSelectorDialog>
    </div>
  );
}
