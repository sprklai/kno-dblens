import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  type EdgeProps,
  MarkerType,
} from "reactflow";

import type { RelationshipMetadata } from "@/types/schema";

import { cn } from "@/lib/utils";
import { useERDSettingsStore } from "@/stores/erd-settings-store";

interface ERDEdgeData {
  relationship: RelationshipMetadata;
  isDimmed?: boolean;
}

/**
 * Get edge color based on color mode and relationship.
 */
function getEdgeColor(
  relationship: RelationshipMetadata,
  colorMode: string,
  colors: {
    edgeExplicitColor: string;
    edgeInferredColor: string;
    edgeCustomColor: string;
    edgeOneToOneColor: string;
    edgeOneToManyColor: string;
    edgeManyToOneColor: string;
    edgeManyToManyColor: string;
  }
): string {
  switch (colorMode) {
    case "by-explicit":
      return relationship.is_explicit
        ? colors.edgeExplicitColor
        : colors.edgeInferredColor;
    case "by-relationship":
      switch (relationship.relationship_type) {
        case "OneToOne":
          return colors.edgeOneToOneColor;
        case "OneToMany":
          return colors.edgeOneToManyColor;
        case "ManyToOne":
          return colors.edgeManyToOneColor;
        case "ManyToMany":
          return colors.edgeManyToManyColor;
        default:
          return colors.edgeExplicitColor;
      }
    case "custom":
      return colors.edgeCustomColor;
    default:
      // Default: use explicit/inferred colors
      return relationship.is_explicit
        ? colors.edgeExplicitColor
        : colors.edgeInferredColor;
  }
}

export function ERDEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<ERDEdgeData>) {
  const { display, colors } = useERDSettingsStore();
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

  // Get relationship type label
  const getTypeLabel = (type: string) => {
    const typeMap: Record<string, string> = {
      OneToOne: "1:1",
      OneToMany: "1:N",
      ManyToOne: "N:1",
      ManyToMany: "N:N",
    };
    return typeMap[type] || "";
  };

  // Determine edge color based on settings
  const isExplicit = relationship.is_explicit;
  const edgeColor = getEdgeColor(relationship, colors.edgeColorMode, colors);
  const edgeStroke = isExplicit ? 2 : 1;
  const edgeDashArray = isExplicit ? "0" : "5,5";
  const baseOpacity = isExplicit ? 1 : 0.8;
  const opacity = isDimmed ? 0.1 : baseOpacity;

  const typeLabel = getTypeLabel(relationship.relationship_type);
  const columnLabel = `${relationship.from_column} → ${relationship.to_column}`;
  const label = `${typeLabel} | ${columnLabel}`;
  const confidence = relationship.confidence
    ? ` (${Math.round(relationship.confidence * 100)}%)`
    : "";

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={MarkerType.ArrowClosed}
        style={{
          stroke: edgeColor,
          strokeWidth: edgeStroke,
          strokeDasharray: edgeDashArray,
          opacity,
        }}
      />

      {/* Edge Label */}
      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: isDimmed ? "none" : "all",
            opacity: isDimmed ? 0.1 : 1,
            transition: "opacity 200ms",
          }}
          className="flex items-center gap-1 rounded-md bg-background px-2 py-1 text-xs shadow-sm transition-colors hover:bg-muted"
        >
          <span
            className={cn(
              "font-medium",
              isExplicit ? "text-primary" : "text-muted-foreground"
            )}
          >
            {label}
          </span>
          {!isExplicit && confidence && (
            <span className="text-[10px] text-muted-foreground">
              {confidence}
            </span>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
