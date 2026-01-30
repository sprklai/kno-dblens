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
    )
    // X force - mild horizontal centering
    .force("x", d3.forceX(centerX).strength(0.02))
    // Y force - mild vertical centering
    .force("y", d3.forceY(centerY).strength(0.02));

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
