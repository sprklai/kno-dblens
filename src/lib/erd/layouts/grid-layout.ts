/**
 * Grid Layout Engine
 *
 * Simple grid arrangement for tables without relationships.
 * Useful as a fallback when hierarchical layouts don't make sense.
 */

import type { Edge, Node } from "reactflow";

import type { SchemaSnapshot } from "@/types/schema";

import type {
  LayoutConfig,
  LayoutEngine,
  LayoutResult,
  LayoutSpacing,
} from "../types";

import { getNodeDimensions } from "./dagre-layout";

/**
 * Apply grid layout to position nodes in rows and columns.
 */
function applyGridLayoutInternal(
  nodes: Node[],
  edges: Edge[],
  schema: SchemaSnapshot | null,
  config: LayoutConfig
): LayoutResult {
  if (!nodes.length) {
    return { nodes: [], edges };
  }

  const nodeCount = nodes.length;
  // Calculate optimal grid columns based on node count
  const cols = Math.ceil(Math.sqrt(nodeCount));

  // Calculate actual node dimensions for proper spacing
  const nodeDimensions = nodes.map((node) => {
    const columns =
      schema?.columns?.filter((c) => c.table_name === node.id) || [];
    return getNodeDimensions(columns.length);
  });

  // Find max dimensions in each column for alignment
  const maxWidthPerCol: number[] = [];
  const maxHeightPerRow: number[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const dims = nodeDimensions[i];

    maxWidthPerCol[col] = Math.max(maxWidthPerCol[col] || 0, dims.width);
    maxHeightPerRow[row] = Math.max(maxHeightPerRow[row] || 0, dims.height);
  }

  // Use spacing from config
  const gapX = config.spacing.nodeSpacing;
  const gapY = config.spacing.rankSpacing;
  const marginX = config.spacing.marginX;
  const marginY = config.spacing.marginY;

  const layoutedNodes = nodes.map((node, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);

    // Calculate position based on preceding column/row widths
    let x = marginX;
    for (let c = 0; c < col; c++) {
      x += (maxWidthPerCol[c] || 200) + gapX;
    }

    let y = marginY;
    for (let r = 0; r < row; r++) {
      y += (maxHeightPerRow[r] || 100) + gapY;
    }

    return {
      ...node,
      position: { x, y },
      draggable: true,
    };
  });

  return { nodes: layoutedNodes, edges };
}

/**
 * Grid layout engine implementation.
 */
export const gridLayoutEngine: LayoutEngine = {
  name: "grid",
  displayName: "Grid",
  isAsync: false,

  apply(
    nodes: Node[],
    edges: Edge[],
    schema: SchemaSnapshot | null,
    config: LayoutConfig
  ): Promise<LayoutResult> {
    const result = applyGridLayoutInternal(nodes, edges, schema, config);
    return Promise.resolve(result);
  },

  getDefaultSpacing(): LayoutSpacing {
    return {
      nodeSpacing: 40,
      rankSpacing: 35,
      marginX: 30,
      marginY: 30,
    };
  },
};
