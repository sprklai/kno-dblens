import { ArrowRight, Link2, TrendingUp } from "lucide-react";

import type { RelationshipMetadata } from "@/types/schema";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface RelationshipListProps {
  outgoingRelationships: RelationshipMetadata[];
  incomingRelationships: RelationshipMetadata[];
  onNavigateToTable?: (tableName: string) => void;
}

export function RelationshipList({
  outgoingRelationships,
  incomingRelationships,
  onNavigateToTable,
}: RelationshipListProps) {
  const hasRelationships =
    outgoingRelationships.length > 0 || incomingRelationships.length > 0;

  if (!hasRelationships) {
    return (
      <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
        No relationships found
      </div>
    );
  }

  const renderRelationshipType = (type: string) => {
    const typeMap: Record<string, string> = {
      OneToOne: "1:1",
      OneToMany: "1:N",
      ManyToOne: "N:1",
      ManyToMany: "N:N",
    };
    return typeMap[type] || type;
  };

  const renderRelationship = (
    rel: RelationshipMetadata,
    direction: "outgoing" | "incoming"
  ) => {
    const isOutgoing = direction === "outgoing";
    const relatedTable = isOutgoing ? rel.to_table : rel.from_table;
    const relatedColumn = isOutgoing ? rel.to_column : rel.from_column;
    const localColumn = isOutgoing ? rel.from_column : rel.to_column;

    return (
      <div
        key={rel.id}
        className="rounded-lg border border-border bg-card p-4 transition-colors hover:bg-accent/50"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {isOutgoing ? (
              <div className="mt-1 rounded-full bg-blue-100 p-1.5 dark:bg-blue-900/30">
                <ArrowRight className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
            ) : (
              <div className="mt-1 rounded-full bg-emerald-100 p-1.5 dark:bg-emerald-900/30">
                <ArrowRight className="h-4 w-4 rotate-180 text-emerald-600 dark:text-emerald-400" />
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Button
                  className="h-auto p-0 font-mono text-base font-semibold text-amber-600 hover:text-amber-700 hover:underline dark:text-amber-400 dark:hover:text-amber-300"
                  variant="link"
                  onClick={() => onNavigateToTable?.(relatedTable)}
                >
                  {relatedTable}
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <code className="rounded-md bg-cyan-100 px-2 py-1 font-mono text-xs font-medium text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400">
                  {localColumn}
                </code>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                <code className="rounded-md bg-cyan-100 px-2 py-1 font-mono text-xs font-medium text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400">
                  {relatedColumn}
                </code>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <Badge className="bg-purple-100 font-mono text-purple-700 hover:bg-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:hover:bg-purple-900/50">
              {renderRelationshipType(rel.relationship_type)}
            </Badge>
            {rel.is_explicit ? (
              <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:bg-emerald-900/50">
                <Link2 className="mr-1.5 h-3 w-3" />
                Foreign Key
              </Badge>
            ) : (
              <Badge
                className="border-orange-300 text-orange-700 dark:border-orange-700 dark:text-orange-400"
                variant="outline"
              >
                <TrendingUp className="mr-1.5 h-3 w-3" />
                Inferred
                {rel.confidence !== null && (
                  <span className="ml-1 font-mono">
                    {Math.round(rel.confidence * 100)}%
                  </span>
                )}
              </Badge>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {outgoingRelationships.length > 0 && (
        <div>
          <div className="mb-3 flex items-center gap-2">
            <div className="rounded-full bg-blue-100 p-1 dark:bg-blue-900/30">
              <ArrowRight className="h-3 w-3 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">
              Outgoing Relationships
            </h3>
            <Badge
              className="ml-1 bg-muted text-muted-foreground"
              variant="secondary"
            >
              {outgoingRelationships.length}
            </Badge>
          </div>
          <div className="space-y-3">
            {outgoingRelationships.map((rel) =>
              renderRelationship(rel, "outgoing")
            )}
          </div>
        </div>
      )}

      {incomingRelationships.length > 0 && (
        <div>
          <div className="mb-3 flex items-center gap-2">
            <div className="rounded-full bg-emerald-100 p-1 dark:bg-emerald-900/30">
              <ArrowRight className="h-3 w-3 rotate-180 text-emerald-600 dark:text-emerald-400" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">
              Incoming Relationships
            </h3>
            <Badge
              className="ml-1 bg-muted text-muted-foreground"
              variant="secondary"
            >
              {incomingRelationships.length}
            </Badge>
          </div>
          <div className="space-y-3">
            {incomingRelationships.map((rel) =>
              renderRelationship(rel, "incoming")
            )}
          </div>
        </div>
      )}
    </div>
  );
}
