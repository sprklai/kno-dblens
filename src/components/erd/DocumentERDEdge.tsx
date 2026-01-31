import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  type EdgeProps,
  MarkerType,
} from "reactflow";

import type { DocumentRelationshipMetadata } from "@/types/schema";

import { cn } from "@/lib/utils";
import { useERDSettingsStore } from "@/stores/erd-settings-store";

interface DocumentERDEdgeData {
  relationship: DocumentRelationshipMetadata;
  isDimmed?: boolean;
}

/**
 * Edge colors by relationship type.
 */
const RELATIONSHIP_COLORS: Record<string, { stroke: string; label: string }> = {
  ManualReference: {
    stroke: "rgb(59, 130, 246)", // blue-500
    label: "text-blue-600 dark:text-blue-400",
  },
  DbRef: {
    stroke: "rgb(139, 92, 246)", // violet-500
    label: "text-violet-600 dark:text-violet-400",
  },
  Embedded: {
    stroke: "rgb(6, 182, 212)", // cyan-500
    label: "text-cyan-600 dark:text-cyan-400",
  },
  ArrayReference: {
    stroke: "rgb(236, 72, 153)", // pink-500
    label: "text-pink-600 dark:text-pink-400",
  },
};

/**
 * Get cardinality label.
 */
function getCardinalityLabel(cardinality: string): string {
  const labels: Record<string, string> = {
    OneToOne: "1:1",
    OneToMany: "1:N",
    ManyToOne: "N:1",
    ManyToMany: "N:N",
  };
  return labels[cardinality] || cardinality;
}

/**
 * Get short relationship type label.
 */
function getRelationshipTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    ManualReference: "Ref",
    DbRef: "DBRef",
    Embedded: "Embed",
    ArrayReference: "Array",
  };
  return labels[type] || type;
}

export function DocumentERDEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<DocumentERDEdgeData>) {
  const { display } = useERDSettingsStore();
  const relationship = data?.relationship;
  const isDimmed = data?.isDimmed ?? false;
  if (!relationship) {
    return null;
  }

  // Use appropriate path based on edge type setting
  const pathParams = {
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  };

  const [edgePath, labelX, labelY] =
    display.edgeType === "smoothstep"
      ? getSmoothStepPath(pathParams)
      : getBezierPath(pathParams);

  const colors = RELATIONSHIP_COLORS[relationship.relationshipType] ?? {
    stroke: "rgb(156, 163, 175)", // gray-400
    label: "text-muted-foreground",
  };

  // Determine edge style based on relationship type
  const isEmbedded = relationship.relationshipType === "Embedded";
  const strokeDasharray = isEmbedded ? "5,5" : "0";
  const strokeWidth = isEmbedded ? 1.5 : 2;
  const baseOpacity = relationship.confidence < 0.7 ? 0.7 : 1;
  const opacity = isDimmed ? 0.1 : baseOpacity;

  // Build label text
  const cardinalityLabel = getCardinalityLabel(relationship.cardinality);
  const typeLabel = getRelationshipTypeLabel(relationship.relationshipType);
  const fieldLabel = relationship.fieldPath;
  const confidenceLabel =
    relationship.confidence < 1
      ? ` (${Math.round(relationship.confidence * 100)}%)`
      : "";

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={MarkerType.ArrowClosed}
        style={{
          stroke: colors.stroke,
          strokeWidth,
          strokeDasharray,
          opacity,
        }}
      />

      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: isDimmed ? "none" : "all",
            opacity: isDimmed ? 0.1 : 1,
            transition: "opacity 200ms",
          }}
          className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs shadow-sm transition-colors hover:bg-muted"
        >
          {/* Type badge */}
          <span
            className={cn(
              "rounded px-1 py-0.5 text-[10px] font-medium leading-none",
              relationship.relationshipType === "ManualReference" &&
                "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
              relationship.relationshipType === "DbRef" &&
                "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400",
              relationship.relationshipType === "Embedded" &&
                "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400",
              relationship.relationshipType === "ArrayReference" &&
                "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400"
            )}
          >
            {typeLabel}
          </span>

          {/* Cardinality + Field path */}
          <span className={cn("font-medium", colors.label)}>
            {cardinalityLabel}
          </span>
          <span className="text-muted-foreground">|</span>
          <span className="text-muted-foreground font-mono text-[11px]">
            {fieldLabel}
          </span>

          {/* Confidence (if inferred) */}
          {confidenceLabel && (
            <span className="text-[10px] text-muted-foreground/70">
              {confidenceLabel}
            </span>
          )}

          {/* Embedded structure indicator */}
          {relationship.embedded && (
            <span className="text-[10px] text-cyan-600 dark:text-cyan-400">
              {relationship.embedded.structure === "Array"
                ? `[${relationship.embedded.avgEmbeddedCount?.toFixed(1) ?? "?"}]`
                : "{}"}
            </span>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
