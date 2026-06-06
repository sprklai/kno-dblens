/**
 * ELK Layout Engine
 *
 * Advanced layered layout using Eclipse Layout Kernel (elkjs).
 * Runs asynchronously in a web worker for better performance with large graphs.
 * Particularly good for ERDs with complex relationship patterns.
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

// ELK types (simplified for our use case)
interface ElkNode {
  id: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  children?: ElkNode[];
}

interface ElkEdge {
  id: string;
  sources: string[];
  targets: string[];
}

interface ElkGraph {
  id: string;
  layoutOptions: Record<string, string>;
  children: ElkNode[];
  edges: ElkEdge[];
}

interface ElkLayoutResult {
  children?: Array<{ id: string; x?: number; y?: number }>;
}

// ELK instance type - uses any to avoid complex type gymnastics with the library
type ElkInstance = { layout: (graph: ElkGraph) => Promise<ElkLayoutResult> };

// Lazy-loaded ELK instance
let elkInstance: ElkInstance | null = null;

async function getELK(): Promise<ElkInstance> {
  if (elkInstance) {
    return elkInstance;
  }

  try {
    // Dynamic import of elkjs
    const ELK = (await import("elkjs/lib/elk.bundled.js")).default;
    elkInstance = new ELK() as ElkInstance;
    return elkInstance;
  } catch (error) {
    throw new Error(
      `Failed to load ELK layout engine: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

/**
 * Map layout direction to ELK direction option.
 */
function mapDirection(direction: string): string {
  const directionMap: Record<string, string> = {
    TB: "DOWN",
    BT: "UP",
    LR: "RIGHT",
    RL: "LEFT",
  };
  return directionMap[direction] || "RIGHT";
}

/**
 * Apply ELK layout algorithm to position nodes.
 */
async function applyElkLayoutInternal(
  nodes: Node[],
  edges: Edge[],
  schema: SchemaSnapshot | null,
  config: LayoutConfig
): Promise<LayoutResult> {
  if (!nodes.length) {
    return { nodes: [], edges };
  }

  const elk = await getELK();
  const schemaColumns = schema?.columns || [];

  // Build ELK graph structure
  const elkNodes: ElkNode[] = nodes.map((node) => {
    const nodeColumns = schemaColumns.filter((c) => c.table_name === node.id);
    const dimensions = getNodeDimensions(nodeColumns.length);
    return {
      id: node.id,
      width: dimensions.width,
      height: dimensions.height,
    };
  });

  const elkEdges: ElkEdge[] = edges.map((edge, index) => ({
    id: `e${index}`,
    sources: [edge.source],
    targets: [edge.target],
  }));

  const graph: ElkGraph = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": mapDirection(config.direction),
      "elk.spacing.nodeNode": String(config.spacing.nodeSpacing),
      "elk.layered.spacing.nodeNodeBetweenLayers": String(
        config.spacing.rankSpacing
      ),
      "elk.padding": `[top=${config.spacing.marginY},left=${config.spacing.marginX},bottom=${config.spacing.marginY},right=${config.spacing.marginX}]`,
      // Optimize edge routing
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      // Keep connected components together
      "elk.separateConnectedComponents": "false",
    },
    children: elkNodes,
    edges: elkEdges,
  };

  const layoutedGraph = await elk.layout(graph);

  // Apply ELK positions to React Flow nodes
  const layoutedNodes = nodes.map((node) => {
    const elkNode = layoutedGraph.children?.find((n) => n.id === node.id);
    return {
      ...node,
      position: {
        x: elkNode?.x ?? 0,
        y: elkNode?.y ?? 0,
      },
      draggable: true,
    };
  });

  return { nodes: layoutedNodes, edges };
}

/**
 * ELK layout engine implementation.
 */
export const elkLayoutEngine: LayoutEngine = {
  name: "elk",
  displayName: "ELK (Advanced)",
  isAsync: true,

  async apply(
    nodes: Node[],
    edges: Edge[],
    schema: SchemaSnapshot | null,
    config: LayoutConfig
  ): Promise<LayoutResult> {
    return applyElkLayoutInternal(nodes, edges, schema, config);
  },

  getDefaultSpacing(): LayoutSpacing {
    return {
      nodeSpacing: 50,
      rankSpacing: 80,
      marginX: 50,
      marginY: 50,
    };
  },
};
