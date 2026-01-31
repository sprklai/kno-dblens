/**
 * Layout Engine Factory
 *
 * Registry and factory for ERD layout engines.
 * Provides a unified API for accessing layout algorithms.
 */

import type { Edge, Node } from "reactflow";

import type { SchemaSnapshot } from "@/types/schema";

import type {
  LayoutAlgorithm,
  LayoutConfig,
  LayoutEngine,
  LayoutEngineInfo,
  LayoutResult,
  LayoutSpacing,
} from "./types";

import { dagreLayoutEngine } from "./layouts/dagre-layout";
import { elkLayoutEngine } from "./layouts/elk-layout";
import { forceLayoutEngine } from "./layouts/force-layout";
import { gridLayoutEngine } from "./layouts/grid-layout";

/**
 * Registry of all available layout engines.
 *
 * Note: d3-dag and d3-hierarchy engines were removed due to severe performance
 * issues with cyclic graphs (common in database schemas). The Sugiyama algorithm
 * in d3-dag has O(n²) complexity and can freeze the browser/app on complex schemas.
 */
const layoutEngineRegistry: Map<LayoutAlgorithm, LayoutEngine> = new Map([
  ["dagre", dagreLayoutEngine],
  ["elk", elkLayoutEngine],
  ["d3-force", forceLayoutEngine],
  ["grid", gridLayoutEngine],
]);

/**
 * Get a layout engine by algorithm name.
 * Falls back to dagre if the requested engine is not found.
 */
export function getLayoutEngine(algorithm: LayoutAlgorithm): LayoutEngine {
  const engine = layoutEngineRegistry.get(algorithm);
  if (!engine) {
    console.warn(
      `Layout engine "${algorithm}" not found, falling back to dagre`
    );
    return dagreLayoutEngine;
  }
  return engine;
}

/**
 * Get information about all available layout engines.
 */
export function getAvailableLayoutEngines(): LayoutEngineInfo[] {
  return [
    {
      name: "dagre",
      displayName: "Dagre (Hierarchical)",
      description:
        "Directed graph layout with clear hierarchy. Best for most ERDs.",
      isAsync: false,
      supportsDirection: true,
    },
    {
      name: "elk",
      displayName: "ELK (Advanced)",
      description:
        "Advanced layered algorithm with optimized edge routing. Good for complex schemas.",
      isAsync: true,
      supportsDirection: true,
    },
    {
      name: "d3-force",
      displayName: "Force (Physics)",
      description:
        "Physics-based simulation where related tables cluster together. Good for exploration.",
      isAsync: true,
      supportsDirection: true,
    },
    {
      name: "grid",
      displayName: "Grid",
      description:
        "Simple grid arrangement. Useful for schemas without relationships.",
      isAsync: false,
      supportsDirection: false,
    },
  ];
}

/**
 * Apply layout with automatic fallback on error.
 * If the requested algorithm fails, falls back to dagre.
 */
export async function applyLayout(
  algorithm: LayoutAlgorithm,
  nodes: Node[],
  edges: Edge[],
  schema: SchemaSnapshot | null,
  config: LayoutConfig
): Promise<LayoutResult> {
  const engine = getLayoutEngine(algorithm);

  try {
    return await engine.apply(nodes, edges, schema, config);
  } catch (error) {
    console.error(`Layout engine "${algorithm}" failed:`, error);

    // If this was already dagre, re-throw
    if (algorithm === "dagre") {
      throw error;
    }

    // Fallback to dagre
    console.warn("Falling back to dagre layout");
    return dagreLayoutEngine.apply(nodes, edges, schema, {
      ...config,
      algorithm: "dagre",
    });
  }
}

/**
 * Get default spacing for a specific algorithm.
 */
export function getDefaultSpacing(algorithm: LayoutAlgorithm): LayoutSpacing {
  const engine = getLayoutEngine(algorithm);
  return engine.getDefaultSpacing();
}

/**
 * Create a default layout configuration.
 */
export function createDefaultLayoutConfig(
  algorithm: LayoutAlgorithm = "dagre"
): LayoutConfig {
  const spacing = getDefaultSpacing(algorithm);
  return {
    algorithm,
    direction: "LR",
    spacing,
  };
}
