import { Database, ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface KeyEntity {
  name: string;
  type: "table" | "view";
  role?: string;
  relationship_count: number;
  row_count?: number;
  description?: string;
}

interface KeyEntitiesListProps {
  entities: KeyEntity[];
  onEntityClick?: (entityName: string) => void;
  className?: string;
}

export function KeyEntitiesList({
  entities,
  onEntityClick,
  className,
}: KeyEntitiesListProps) {
  if (entities.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Database className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No key entities identified</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      {entities.map((entity) => (
        <div
          key={entity.name}
          className="rounded-lg border bg-card p-4 hover:bg-accent/50 transition-colors"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Database className="h-4 w-4 shrink-0 text-primary" />
                <h3 className="font-mono font-medium text-sm truncate">
                  {entity.name}
                </h3>
                {entity.role && (
                  <Badge variant="secondary" className="text-xs">
                    {entity.role}
                  </Badge>
                )}
              </div>

              {entity.description && (
                <p className="text-sm text-muted-foreground mt-2">
                  {entity.description}
                </p>
              )}

              <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
                <span>
                  {entity.relationship_count}{" "}
                  {entity.relationship_count === 1
                    ? "relationship"
                    : "relationships"}
                </span>
                {entity.row_count !== undefined && (
                  <>
                    <span>•</span>
                    <span>{entity.row_count.toLocaleString()} rows</span>
                  </>
                )}
              </div>
            </div>

            {onEntityClick && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onEntityClick(entity.name)}
              >
                <ExternalLink className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
