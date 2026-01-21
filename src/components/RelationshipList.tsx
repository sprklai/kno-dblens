import { ArrowRight, Link2, TrendingUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RelationshipMetadata } from "@/types/schema";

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
                className="flex items-center justify-between rounded-md border border-border p-3 hover:bg-accent"
            >
                <div className="flex flex-1 items-center gap-3">
                    {isOutgoing ? (
                        <ArrowRight className="h-4 w-4 text-blue-500" />
                    ) : (
                        <ArrowRight className="h-4 w-4 rotate-180 text-green-500" />
                    )}

                    <div className="flex-1">
                        <div className="flex items-center gap-2">
                            <Button
                                className="h-auto p-0 font-mono text-sm font-medium hover:underline"
                                variant="link"
                                onClick={() => onNavigateToTable?.(relatedTable)}
                            >
                                {relatedTable}
                            </Button>
                            <span className="text-xs text-muted-foreground">
                                ({relatedColumn})
                            </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                                {localColumn}
                            </code>
                            <ArrowRight className="h-3 w-3 text-muted-foreground" />
                            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                                {relatedColumn}
                            </code>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Badge variant="secondary">
                            {renderRelationshipType(rel.relationship_type)}
                        </Badge>
                        {rel.is_explicit ? (
                            <Badge variant="default">
                                <Link2 className="mr-1 h-3 w-3" />
                                FK
                            </Badge>
                        ) : (
                            <Badge variant="outline">
                                <TrendingUp className="mr-1 h-3 w-3" />
                                Inferred
                                {rel.confidence !== null && (
                                    <span className="ml-1">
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
        <div className="space-y-4">
            {outgoingRelationships.length > 0 && (
                <div>
                    <h3 className="mb-2 text-sm font-semibold">
                        Outgoing Relationships ({outgoingRelationships.length})
                    </h3>
                    <div className="space-y-2">
                        {outgoingRelationships.map((rel) =>
                            renderRelationship(rel, "outgoing")
                        )}
                    </div>
                </div>
            )}

            {incomingRelationships.length > 0 && (
                <div>
                    <h3 className="mb-2 text-sm font-semibold">
                        Incoming Relationships ({incomingRelationships.length})
                    </h3>
                    <div className="space-y-2">
                        {incomingRelationships.map((rel) =>
                            renderRelationship(rel, "incoming")
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
