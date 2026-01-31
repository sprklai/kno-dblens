import { Braces, Hash, Link2, List } from "@/lib/icons";

import type { FieldMetadata } from "@/types/schema";

import { Badge } from "@/components/ui/badge";
import { HoverCard, HoverCardContent } from "@/components/ui/hover-card";
import {
  useAttributeTerm,
  useItemTerm,
  useNoAttributesMessage,
} from "@/hooks/use-terminology";

// Note: useAttributeTerm and useItemTerm are used in FieldRow component

interface FieldMetadataListProps {
  fields: FieldMetadata[];
}

export function FieldMetadataList({ fields }: FieldMetadataListProps) {
  const noAttributesMessage = useNoAttributesMessage();

  if (fields.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
        {noAttributesMessage}
      </div>
    );
  }

  // Sort fields: root fields first, then by presence percentage descending
  const sortedFields = [...fields].sort((a, b) => {
    const aDepth = a.name.split(".").length;
    const bDepth = b.name.split(".").length;
    if (aDepth !== bDepth) return aDepth - bDepth;
    return b.presencePercentage - a.presencePercentage;
  });

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="border-b border-border bg-muted/50">
          <tr className="text-left">
            <th className="px-4 py-3 font-semibold text-foreground">Field</th>
            <th className="px-4 py-3 font-semibold text-foreground">Types</th>
            <th className="px-4 py-3 font-semibold text-foreground">
              Presence
            </th>
            <th className="px-4 py-3 font-semibold text-foreground">
              Properties
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {sortedFields.map((field, index) => (
            <FieldRow key={field.name} field={field} index={index} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface FieldRowProps {
  field: FieldMetadata;
  index: number;
}

function FieldRow({ field, index }: FieldRowProps) {
  const attributeTerm = useAttributeTerm();
  const itemTermPlural = useItemTerm(true);
  const depth = field.name.split(".").length - 1;
  const fieldName = field.name.split(".").pop() || field.name;

  const getBsonTypeColor = (type: string): string => {
    switch (type) {
      case "String":
        return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
      case "Int32":
      case "Int64":
      case "Double":
      case "Decimal128":
        return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
      case "Bool":
        return "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400";
      case "Date":
      case "Timestamp":
        return "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400";
      case "ObjectId":
        return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
      case "Object":
        return "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400";
      case "Array":
        return "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400";
      case "Null":
        return "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400";
      default:
        return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
    }
  };

  const getPresenceColor = (percentage: number): string => {
    if (percentage >= 90) return "bg-emerald-500 dark:bg-emerald-600";
    if (percentage >= 70) return "bg-green-500 dark:bg-green-600";
    if (percentage >= 50) return "bg-yellow-500 dark:bg-yellow-600";
    if (percentage >= 25) return "bg-orange-500 dark:bg-orange-600";
    return "bg-red-500 dark:bg-red-600";
  };

  return (
    <tr
      className={`transition-colors hover:bg-accent/50 ${
        index % 2 === 0 ? "bg-background" : "bg-muted/20"
      }`}
    >
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          {/* Indentation for nested fields */}
          {depth > 0 && (
            <span
              className="text-muted-foreground"
              style={{ marginLeft: `${depth * 12}px` }}
            >
              └─
            </span>
          )}
          {field.isEmbeddedDocument && (
            <Braces
              className="h-4 w-4 text-cyan-600"
              aria-label="Embedded document"
            />
          )}
          {field.isArray && !field.isEmbeddedDocument && (
            <List className="h-4 w-4 text-pink-600" aria-label="Array field" />
          )}
          {field.isReference && (
            <Link2
              className="h-4 w-4 text-purple-600"
              aria-label="Reference field"
            />
          )}
          {field.isIndexed && (
            <Hash
              className="h-4 w-4 text-amber-600"
              aria-label="Indexed field"
            />
          )}
          <span className="font-mono font-semibold">{fieldName}</span>
        </div>
        {field.name !== fieldName && (
          <div className="mt-1 text-xs text-muted-foreground">{field.name}</div>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1">
          {field.dataTypes.map((type) => (
            <code
              key={type}
              className={`rounded px-1.5 py-0.5 font-mono text-xs font-medium ${getBsonTypeColor(type)}`}
            >
              {type}
            </code>
          ))}
        </div>
      </td>
      <td className="px-4 py-3">
        <HoverCard
          content={
            <HoverCardContent>
              <p className="mb-2 text-sm font-semibold">
                {attributeTerm} Presence
              </p>
              <p className="text-xs text-muted-foreground">
                This {attributeTerm.toLowerCase()} is present in{" "}
                {field.presencePercentage.toFixed(1)}% of{" "}
                {itemTermPlural.toLowerCase()}.
              </p>
              {field.presencePercentage < 100 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {attributeTerm}s with less than 100% presence are optional in
                  some {itemTermPlural.toLowerCase()}.
                </p>
              )}
            </HoverCardContent>
          }
        >
          <div className="w-full max-w-[100px]">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium">
                {field.presencePercentage.toFixed(0)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all ${getPresenceColor(field.presencePercentage)}`}
                style={{ width: `${field.presencePercentage}%` }}
              />
            </div>
          </div>
        </HoverCard>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          {field.isIndexed && (
            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:hover:bg-amber-900/50">
              INDEXED
            </Badge>
          )}
          {field.isArray && (
            <Badge
              className="border-pink-300 text-pink-700 dark:border-pink-700 dark:text-pink-400"
              variant="outline"
            >
              ARRAY
              {field.arrayStats && (
                <span className="ml-1 opacity-75">
                  ({field.arrayStats.minLength}-{field.arrayStats.maxLength})
                </span>
              )}
            </Badge>
          )}
          {field.isEmbeddedDocument && (
            <Badge
              className="border-cyan-300 text-cyan-700 dark:border-cyan-700 dark:text-cyan-400"
              variant="outline"
            >
              EMBEDDED
            </Badge>
          )}
          {field.isReference && (
            <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:hover:bg-purple-900/50">
              REF → {field.referenceTarget || "?"}
            </Badge>
          )}
        </div>
      </td>
    </tr>
  );
}
