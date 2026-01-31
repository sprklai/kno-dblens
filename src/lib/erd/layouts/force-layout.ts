/**
 * D3-Force Layout Engine
 *
 * Physics-based force simulation layout using d3-force.
 * Creates organic-looking layouts where related nodes cluster together.
 * Good for exploring data relationships and patterns.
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

// Types for d3-force (simplified)
interface SimulationNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fx?: number | null;
  fy?: number | null;
}

interface SimulationLink {
  source: string | SimulationNode;
  target: string | SimulationNode;
}

// Lazy-loaded d3-force
let d3Force: typeof import("d3-force") | null = null;

async function getD3Force(): Promise<typeof import("d3-force")> {
  if (d3Force) {
    return d3Force;
  }

  try {
    d3Force = await import("d3-force");
    return d3Force;
  } catch (error) {
    throw new Error(
      `Failed to load d3-force layout engine: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

/**
 * Compute node ranks using topological ordering (BFS from sources).
 * Source nodes (no incoming edges) get rank 0, others get max(parent ranks) + 1.
 * This determines the position along the primary axis for directional layouts.
 */
function computeNodeRanks(
  nodeIds: string[],
  edges: Edge[]
): Map<string, number> {
  const ranks = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  // Initialize all nodes
  for (const id of nodeIds) {
    adjacency.set(id, []);
    inDegree.set(id, 0);
    ranks.set(id, 0);
  }

  // Build adjacency list and in-degree counts
  for (const edge of edges) {
    const neighbors = adjacency.get(edge.source);
    if (neighbors) {
      neighbors.push(edge.target);
    }
    inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
  }

  // BFS from source nodes (nodes with no incoming edges)
  const queue = nodeIds.filter((id) => inDegree.get(id) === 0);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentRank = ranks.get(current) || 0;

    for (const neighbor of adjacency.get(current) || []) {
      const newRank = currentRank + 1;
      const existingRank = ranks.get(neighbor) || 0;
      if (newRank > existingRank) {
        ranks.set(neighbor, newRank);
      }

      const newInDegree = (inDegree.get(neighbor) || 1) - 1;
      inDegree.set(neighbor, newInDegree);
      if (newInDegree === 0) {
        queue.push(neighbor);
      }
    }
  }

  return ranks;
}

/**
 * Apply force-directed layout using d3-force simulation.
 */
async function applyForceLayoutInternal(
  nodes: Node[],
  edges: Edge[],
  schema: SchemaSnapshot | null,
  config: LayoutConfig
): Promise<LayoutResult> {
  if (!nodes.length) {
    return { nodes: [], edges };
  }

  const d3 = await getD3Force();
  const schemaColumns = schema?.columns || [];

  // Calculate center point for the simulation
  const centerX = 400;
  const centerY = 300;

  // Create simulation nodes with dimensions
  const simNodes: SimulationNode[] = nodes.map((node, i) => {
    const nodeColumns = schemaColumns.filter((c) => c.table_name === node.id);
    const dimensions = getNodeDimensions(nodeColumns.length);
    // Spread nodes out initially based on index
    const angle = (2 * Math.PI * i) / nodes.length;
    const radius = Math.min(nodes.length * 30, 500);
    return {
      id: node.id,
      x: centerX + radius * Math.cos(angle),
      y: centerY + radius * Math.sin(angle),
      width: dimensions.width,
      height: dimensions.height,
    };
  });

  // Create simulation links
  const simLinks: SimulationLink[] = edges.map((edge) => ({
    source: edge.source,
    target: edge.target,
  }));

  // Compute node ranks for directional layout
  const nodeRanks = computeNodeRanks(
    nodes.map((n) => n.id),
    edges
  );
  const maxRank = Math.max(...nodeRanks.values(), 1);

  // Determine direction configuration
  const isHorizontal = config.direction === "LR" || config.direction === "RL";
  const isReversed = config.direction === "RL" || config.direction === "BT";

  // Calculate target position along primary axis based on rank
  const getRankPosition = (nodeId: string): number => {
    const rank = nodeRanks.get(nodeId) || 0;
    const normalizedRank = rank / maxRank; // 0 to 1
    const position = isReversed ? 1 - normalizedRank : normalizedRank;

    const spread = config.spacing.rankSpacing * maxRank;
    const start = config.spacing.marginX;

    return start + position * spread;
  };

  // Configure forces based on spacing config
  const linkDistance = config.spacing.nodeSpacing + config.spacing.rankSpacing;
  const chargeStrength = -config.spacing.nodeSpacing * 15;

  // Create force simulation
  const simulation = d3
    .forceSimulation<SimulationNode>(simNodes)
    // Link force - pulls connected nodes together
    .force(
      "link",
      d3
        .forceLink<SimulationNode, SimulationLink>(simLinks)
        .id((d) => d.id)
        .distance(linkDistance)
        .strength(0.5)
    )
    // Charge force - nodes repel each other
    .force("charge", d3.forceManyBody().strength(chargeStrength))
    // Center force - keeps graph centered
    .force("center", d3.forceCenter(centerX, centerY))
    // Collision force - prevents node overlap using actual dimensions
    .force(
      "collision",
      d3
        .forceCollide<SimulationNode>()
        .radius((d) => Math.max(d.width, d.height) / 2 + 10)
        .strength(0.8)
    );

  // Apply directional forces based on rank position
  // Strong force along primary axis (rank direction), weak centering on secondary axis
  if (isHorizontal) {
    simulation
      .force(
        "x",
        d3.forceX<SimulationNode>((d) => getRankPosition(d.id)).strength(0.3)
      )
      .force("y", d3.forceY(centerY).strength(0.05));
  } else {
    simulation
      .force("x", d3.forceX(centerX).strength(0.05))
      .force(
        "y",
        d3.forceY<SimulationNode>((d) => getRankPosition(d.id)).strength(0.3)
      );
  }

  // Run simulation synchronously (300 iterations is usually enough)
  const iterations = 300;
  simulation.stop();
  for (let i = 0; i < iterations; i++) {
    simulation.tick();
  }

  // Extract final positions, adjusting for margins
  const minX = Math.min(...simNodes.map((n) => n.x - n.width / 2));
  const minY = Math.min(...simNodes.map((n) => n.y - n.height / 2));
  const offsetX = config.spacing.marginX - minX;
  const offsetY = config.spacing.marginY - minY;

  const layoutedNodes = nodes.map((node) => {
    const simNode = simNodes.find((n) => n.id === node.id);
    return {
      ...node,
      position: {
        x: (simNode?.x ?? 0) - (simNode?.width ?? 200) / 2 + offsetX,
        y: (simNode?.y ?? 0) - (simNode?.height ?? 100) / 2 + offsetY,
      },
      draggable: true,
    };
  });

  return { nodes: layoutedNodes, edges };
}

/**
 * D3-Force layout engine implementation.
 */
export const forceLayoutEngine: LayoutEngine = {
  name: "d3-force",
  displayName: "Force (Physics)",
  isAsync: true, // Uses async dynamic import

  async apply(
    nodes: Node[],
    edges: Edge[],
    schema: SchemaSnapshot | null,
    config: LayoutConfig
  ): Promise<LayoutResult> {
    return applyForceLayoutInternal(nodes, edges, schema, config);
  },

  getDefaultSpacing(): LayoutSpacing {
    return {
      nodeSpacing: 80,
      rankSpacing: 100,
      marginX: 50,
      marginY: 50,
    };
  },
};
