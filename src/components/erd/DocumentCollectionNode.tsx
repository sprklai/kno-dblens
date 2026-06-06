import { Handle, Position } from "reactflow";

import type {
  CollectionMetadata,
  FieldMetadata,
  BsonType,
} from "@/types/schema";

import {
  Database,
  Eye,
  Clock,
  Link2,
  Braces,
  ListTree,
  Hash,
} from "@/lib/icons";
import { cn } from "@/lib/utils";

interface DocumentCollectionNodeData {
  collection: CollectionMetadata;
  fields: FieldMetadata[];
  isSelected: boolean;
  isHighlighted?: boolean;
  isDimmed?: boolean;
}

/**
 * Get color for BSON type badge.
 */
function getBsonTypeColor(type: BsonType): string {
  const colors: Record<BsonType, string> = {
    String:
      "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    Int32: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    Int64: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    Double: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    Decimal128:
      "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    Bool: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
    Date: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
    Timestamp:
      "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
    ObjectId:
      "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
    Object: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400",
    Array: "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400",
    BinData: "bg-gray-100 text-gray-700 dark:bg-gray-800/30 dark:text-gray-400",
    Null: "bg-gray-100 text-gray-500 dark:bg-gray-800/30 dark:text-gray-500",
    Regex: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
    JavaScript:
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
    MinKey: "bg-gray-100 text-gray-700 dark:bg-gray-800/30 dark:text-gray-400",
    MaxKey: "bg-gray-100 text-gray-700 dark:bg-gray-800/30 dark:text-gray-400",
  };
  return (
    colors[type] ||
    "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400"
  );
}

/**
 * Get short display name for BSON type.
 */
function getBsonTypeLabel(type: BsonType): string {
  const labels: Record<BsonType, string> = {
    String: "str",
    Int32: "i32",
    Int64: "i64",
    Double: "dbl",
    Decimal128: "dec",
    Bool: "bool",
    Date: "date",
    Timestamp: "ts",
    ObjectId: "oid",
    Object: "obj",
    Array: "arr",
    BinData: "bin",
    Null: "null",
    Regex: "regex",
    JavaScript: "js",
    MinKey: "min",
    MaxKey: "max",
  };
  return labels[type] || type;
}

/**
 * Get icon for collection type.
 */
function getCollectionIcon(type: string) {
  switch (type) {
    case "View":
      return Eye;
    case "TimeSeries":
      return Clock;
    default:
      return Database;
  }
}

/**
 * Format document count for display.
 */
function formatDocumentCount(count?: number): string {
  if (count === undefined) return "";
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return count.toString();
}

export function DocumentCollectionNode({
  data,
}: {
  data: DocumentCollectionNodeData;
}) {
  const { collection, fields, isSelected, isHighlighted, isDimmed } = data;

  // Sort fields: _id first, then references, then regular fields
  const sortedFields = [...fields].sort((a, b) => {
    // _id always first
    if (a.name === "_id") return -1;
    if (b.name === "_id") return 1;
    // References next
    if (a.isReference && !b.isReference) return -1;
    if (!a.isReference && b.isReference) return 1;
    // Embedded documents next
    if (a.isEmbeddedDocument && !b.isEmbeddedDocument) return -1;
    if (!a.isEmbeddedDocument && b.isEmbeddedDocument) return 1;
    // Alphabetical otherwise
    return a.name.localeCompare(b.name);
  });

  const Icon = getCollectionIcon(collection.collectionType);

  return (
    <div
      className={cn(
        "min-w-[200px] max-w-[280px] rounded-lg border-2 bg-card shadow-sm transition-opacity duration-200",
        isSelected
          ? "border-emerald-500 shadow-md"
          : isHighlighted
            ? "border-emerald-400/70"
            : "border-border hover:border-emerald-400/50",
        isDimmed && "opacity-20 pointer-events-none"
      )}
    >
      {/* Collection Header */}
      <div
        className={cn(
          "flex items-center gap-2 rounded-t-lg border-b px-3 py-2",
          isSelected
            ? "bg-emerald-500/10 border-emerald-500/20"
            : "bg-emerald-50/50 dark:bg-emerald-950/20 border-border"
        )}
      >
        <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm truncate">
            {collection.name}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{collection.collectionType}</span>
            {collection.estimatedDocumentCount !== undefined && (
              <>
                <span className="text-muted-foreground/50">•</span>
                <span className="font-mono">
                  {formatDocumentCount(collection.estimatedDocumentCount)} docs
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Fields List */}
      <div className="max-h-[400px] overflow-auto px-2 py-2">
        {sortedFields.length === 0 ? (
          <div className="text-xs text-muted-foreground text-center py-2">
            No fields detected
          </div>
        ) : (
          <div className="space-y-0.5">
            {sortedFields.map((field) => (
              <div
                key={field.name}
                className="flex items-center gap-1.5 text-xs py-0.5 px-1 rounded hover:bg-muted/50"
              >
                {/* Field indicator icon */}
                {field.name === "_id" ? (
                  <Hash className="h-3 w-3 shrink-0 text-amber-500" />
                ) : field.isReference ? (
                  <Link2 className="h-3 w-3 shrink-0 text-blue-500" />
                ) : field.isEmbeddedDocument ? (
                  <Braces className="h-3 w-3 shrink-0 text-cyan-500" />
                ) : field.isArray ? (
                  <ListTree className="h-3 w-3 shrink-0 text-pink-500" />
                ) : (
                  <div className="h-3 w-3 shrink-0" />
                )}

                {/* Field name */}
                <span
                  className={cn(
                    "flex-1 truncate",
                    field.name === "_id" && "font-medium",
                    field.isReference && "text-blue-600 dark:text-blue-400"
                  )}
                  title={field.name}
                >
                  {field.name}
                </span>

                {/* BSON type badges - show primary type */}
                {field.dataTypes.length > 0 && (
                  <span
                    className={cn(
                      "px-1 py-0.5 rounded text-[10px] font-mono leading-none",
                      getBsonTypeColor(field.dataTypes[0])
                    )}
                    title={field.dataTypes.join(", ")}
                  >
                    {getBsonTypeLabel(field.dataTypes[0])}
                    {field.dataTypes.length > 1 && (
                      <span className="ml-0.5 opacity-60">
                        +{field.dataTypes.length - 1}
                      </span>
                    )}
                  </span>
                )}

                {/* Presence percentage */}
                {field.presencePercentage < 100 && (
                  <span
                    className="text-[10px] text-muted-foreground tabular-nums"
                    title={`Present in ${field.presencePercentage.toFixed(1)}% of documents`}
                  >
                    {Math.round(field.presencePercentage)}%
                  </span>
                )}

                {/* Handles for connections */}
                <Handle
                  type="source"
                  position={Position.Right}
                  id={`${field.name}-source`}
                  className={cn(
                    "right-[-6px]! h-2! w-2! border-2! border-background!",
                    field.isReference
                      ? "bg-blue-500!"
                      : field.name === "_id"
                        ? "bg-amber-500!"
                        : "bg-muted-foreground!"
                  )}
                />
                <Handle
                  type="target"
                  position={Position.Left}
                  id={`${field.name}-target`}
                  className={cn(
                    "left-[-6px]! h-2! w-2! border-2! border-background!",
                    field.isReference
                      ? "bg-blue-500!"
                      : field.name === "_id"
                        ? "bg-amber-500!"
                        : "bg-muted-foreground!"
                  )}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Node-level handles for general connections */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-source"
        className="bottom-[-6px]! h-2! w-2! border-2! border-background! bg-emerald-500!"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="top-target"
        className="top-[-6px]! h-2! w-2! border-2! border-background! bg-emerald-500!"
      />
    </div>
  );
}
