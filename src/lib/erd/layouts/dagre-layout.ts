/**
 * Dagre Layout Engine
 *
 * Hierarchical directed graph layout using the dagre library.
 * Best for ERDs with clear parent-child relationships.
 */

import type { Edge, Node } from "reactflow";

import dagre from "dagre";

import type { SchemaSnapshot } from "@/types/schema";

import type {
  LayoutConfig,
  LayoutEngine,
  LayoutResult,
  LayoutSpacing,
} from "../types";

/**
 * Calculate node dimensions based on column count.
 * This ensures dagre allocates appropriate space for each table.
 */
export function getNodeDimensions(columnCount: number): {
  width: number;
  height: number;
} {
  const minWidth = 200;
  const headerHeight = 50;
  const columnRowHeight = 20;

  const width = minWidth;
  const height = headerHeight + columnCount * columnRowHeight;

  return { width, height };
}

/**
 * Calculate optimal spacing based on graph density.
 * Adapts spacing to prevent overcrowding or excessive whitespace.
 */
export function calculateOptimalSpacing(
  nodes: Node[],
  edges: Edge[],
  schema: SchemaSnapshot | null
): { nodesep: number; ranksep: number; edgesep: number } {
  const nodeCount = nodes.length;
  const edgeCount = edges.length;

  // Calculate average columns per table for height estimation
  let totalColumns = 0;
  if (schema?.columns) {
    for (const node of nodes) {
      const cols = schema.columns.filter((c) => c.table_name === node.id);
      totalColumns += cols.length;
    }
  }
  const avgColumns = nodeCount > 0 ? totalColumns / nodeCount : 5;

  // Graph density: ratio of edges to possible edges
  const maxEdges = (nodeCount * (nodeCount - 1)) / 2;
  const density = maxEdges > 0 ? edgeCount / maxEdges : 0;

  // Base spacing - smaller for denser graphs
  let nodesep: number;
  let ranksep: number;
  let edgesep: number;

  if (nodeCount <= 5) {
    // Very small graph - generous spacing
    nodesep = 60;
    ranksep = 80;
    edgesep = 30;
  } else if (nodeCount <= 15) {
    // Medium graph - moderate spacing
    nodesep = 50;
    ranksep = 70;
    edgesep = 25;
  } else if (nodeCount <= 30) {
    // Large graph - compact spacing
    nodesep = 40;
    ranksep = 60;
    edgesep = 20;
  } else {
    // Very large graph - minimal spacing
    nodesep = 30;
    ranksep = 50;
    edgesep = 15;
  }

  // Adjust for density - denser graphs need slightly more space for edges
  if (density > 0.3) {
    edgesep = Math.min(edgesep * 1.5, 40);
  }

  // Adjust for average columns - more columns mean taller nodes
  if (avgColumns > 10) {
    nodesep = Math.max(nodesep * 0.8, 25);
  }

  return { nodesep, ranksep, edgesep };
}

/**
 * Apply dagre layout algorithm to position nodes.
 */
function applyDagreLayoutInternal(
  nodes: Node[],
  edges: Edge[],
  schema: SchemaSnapshot | null,
  config: LayoutConfig
): LayoutResult {
  if (!nodes.length) {
    return { nodes: [], edges: [] };
  }

  // Create a new dagre graph for each layout call
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  const schemaColumns = schema?.columns || [];

  // Use custom spacing from config, falling back to calculated optimal
  const { nodesep, ranksep, edgesep } = calculateOptimalSpacing(
    nodes,
    edges,
    schema
  );

  // Map config spacing to dagre options
  const nodeSpacing = config.spacing.nodeSpacing || nodesep;
  const rankSpacing = config.spacing.rankSpacing || ranksep;

  // Configure dagre graph
  dagreGraph.setGraph({
    rankdir: config.direction,
    nodesep: nodeSpacing,
    ranksep: rankSpacing,
    edgesep,
    marginx: config.spacing.marginX,
    marginy: config.spacing.marginY,
  });

  // Add nodes to dagre graph
  for (const node of nodes) {
    const nodeColumns = schemaColumns.filter((c) => c.table_name === node.id);
    const dimensions = getNodeDimensions(nodeColumns.length);

    dagreGraph.setNode(node.id, {
      width: dimensions.width,
      height: dimensions.height,
    });
  }

  // Add edges to dagre graph
  for (const edge of edges) {
    dagreGraph.setEdge(edge.source, edge.target);
  }

  // Calculate layout
  dagre.layout(dagreGraph);

  // Apply calculated positions to nodes
  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWithPosition.width / 2,
        y: nodeWithPosition.y - nodeWithPosition.height / 2,
      },
      draggable: true,
    };
  });

  return { nodes: layoutedNodes, edges };
}

/**
 * Dagre layout engine implementation.
 */
export const dagreLayoutEngine: LayoutEngine = {
  name: "dagre",
  displayName: "Dagre (Hierarchical)",
  isAsync: false,

  apply(
    nodes: Node[],
    edges: Edge[],
    schema: SchemaSnapshot | null,
    config: LayoutConfig
  ): Promise<LayoutResult> {
    const result = applyDagreLayoutInternal(nodes, edges, schema, config);
    return Promise.resolve(result);
  },

  getDefaultSpacing(): LayoutSpacing {
    return {
      nodeSpacing: 50,
      rankSpacing: 70,
      marginX: 40,
      marginY: 40,
    };
  },
};
