import type { Node, Edge } from "reactflow";

import dagre from "dagre";

/**
 * Shared layout utilities for ERD panels.
 * Used by both relational (ERDPanel) and document (DocumentERDPanel) diagrams.
 */

export interface NodeDimensionConfig {
  minWidth?: number;
  headerHeight?: number;
  rowHeight?: number;
}

export interface LayoutSpacing {
  nodesep: number;
  ranksep: number;
  edgesep: number;
}

export interface LayoutConfig {
  direction?: "LR" | "TB";
  nodesep?: number;
  ranksep?: number;
  edgesep?: number;
  marginx?: number;
  marginy?: number;
}

const DEFAULT_NODE_CONFIG: NodeDimensionConfig = {
  minWidth: 200,
  headerHeight: 50,
  rowHeight: 20,
};

/**
 * Calculate node dimensions based on item count (columns or fields).
 */
export function getNodeDimensions(
  itemCount: number,
  config: NodeDimensionConfig = {}
): { width: number; height: number } {
  const { minWidth, headerHeight, rowHeight } = {
    ...DEFAULT_NODE_CONFIG,
    ...config,
  };

  const width = minWidth!;
  const height = headerHeight! + itemCount * rowHeight!;

  return { width, height };
}

/**
 * Format cache timestamp for display.
 */
export function formatCacheTimestamp(timestamp: number | null): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const now = new Date();

  // Check if the date is invalid or from epoch (1970)
  const epochTime = new Date(0).getTime();
  const minimumValidTime = new Date("2020-01-01").getTime();

  if (date.getTime() <= epochTime || date.getTime() < minimumValidTime) {
    return "";
  }

  // Reject future timestamps
  if (date.getTime() > now.getTime()) {
    return "";
  }

  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString();
}

/**
 * Calculate optimal spacing based on graph density.
 */
export function calculateOptimalSpacing(
  nodeCount: number,
  edgeCount: number,
  avgItemsPerNode: number
): LayoutSpacing {
  // Graph density: ratio of edges to possible edges
  const maxEdges = (nodeCount * (nodeCount - 1)) / 2;
  const density = maxEdges > 0 ? edgeCount / maxEdges : 0;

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

  // Adjust for average items - more items mean taller nodes
  if (avgItemsPerNode > 10) {
    nodesep = Math.max(nodesep * 0.8, 25);
  }

  return { nodesep, ranksep, edgesep };
}

/**
 * Apply Dagre layout to nodes and edges.
 */
export function applyDagreLayout(
  nodes: Node[],
  edges: Edge[],
  getNodeItemCount: (nodeId: string) => number,
  config?: LayoutConfig
): { nodes: Node[]; edges: Edge[] } {
  if (nodes.length === 0) {
    return { nodes, edges };
  }

  // When no edges exist, use grid layout for better visualization
  if (edges.length === 0 && nodes.length > 0) {
    return applyGridLayout(nodes, getNodeItemCount);
  }

  // Calculate average items per node
  let totalItems = 0;
  for (const node of nodes) {
    totalItems += getNodeItemCount(node.id);
  }
  const avgItems = nodes.length > 0 ? totalItems / nodes.length : 5;

  // Calculate optimal spacing
  const spacing = calculateOptimalSpacing(nodes.length, edges.length, avgItems);

  // Create a new dagre graph for this layout
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  // Use TB (Top to Bottom) for more compact layout when many nodes
  const useTopBottom = nodes.length > 15;
  dagreGraph.setGraph({
    rankdir: config?.direction ?? (useTopBottom ? "TB" : "LR"),
    nodesep: config?.nodesep ?? spacing.nodesep,
    ranksep: config?.ranksep ?? spacing.ranksep,
    edgesep: config?.edgesep ?? spacing.edgesep,
    marginx: config?.marginx ?? 40,
    marginy: config?.marginy ?? 40,
  });

  // Add nodes to dagre graph
  for (const node of nodes) {
    const itemCount = getNodeItemCount(node.id);
    const dimensions = getNodeDimensions(itemCount);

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
 * Apply grid layout for when no relationships exist (fallback).
 */
export function applyGridLayout(
  nodes: Node[],
  getNodeItemCount: (nodeId: string) => number
): { nodes: Node[]; edges: Edge[] } {
  const nodeCount = nodes.length;
  const cols = Math.ceil(Math.sqrt(nodeCount));

  // Calculate actual node dimensions for proper spacing
  const nodeDimensions = nodes.map((node) => {
    const itemCount = getNodeItemCount(node.id);
    return getNodeDimensions(itemCount);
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

  // Dynamic gap based on node count
  const gapX = nodeCount > 20 ? 30 : nodeCount > 10 ? 40 : 50;
  const gapY = nodeCount > 20 ? 25 : nodeCount > 10 ? 35 : 45;

  const layoutedNodes = nodes.map((node, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);

    // Calculate position based on preceding column/row widths
    let x = 30; // Initial margin
    for (let c = 0; c < col; c++) {
      x += (maxWidthPerCol[c] || 200) + gapX;
    }

    let y = 30; // Initial margin
    for (let r = 0; r < row; r++) {
      y += (maxHeightPerRow[r] || 100) + gapY;
    }

    return {
      ...node,
      position: { x, y },
      draggable: true,
    };
  });

  return { nodes: layoutedNodes, edges: [] };
}
