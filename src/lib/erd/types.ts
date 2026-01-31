/**
 * ERD Layout Configuration Types
 *
 * Defines the type system for configurable layout algorithms, spacing,
 * and the LayoutEngine interface that all layout implementations must follow.
 */

import type { Edge, Node } from "reactflow";

import type { SchemaSnapshot } from "@/types/schema";

/**
 * Available layout algorithms for ERD diagrams.
 * - dagre: Hierarchical directed graph layout (default)
 * - elk: Eclipse Layout Kernel - advanced layered algorithm
 * - d3-force: Physics-based force simulation
 * - grid: Simple grid arrangement fallback
 *
 * Note: d3-hierarchy and d3-dag were removed due to performance issues
 * with cyclic graphs common in database schemas.
 */
export type LayoutAlgorithm = "dagre" | "elk" | "d3-force" | "grid";

/**
 * Layout direction for hierarchical algorithms.
 * - TB: Top to Bottom
 * - LR: Left to Right
 * - BT: Bottom to Top
 * - RL: Right to Left
 */
export type LayoutDirection = "TB" | "LR" | "BT" | "RL";

/**
 * Spacing configuration for layout algorithms.
 */
export interface LayoutSpacing {
  /** Gap between sibling nodes */
  nodeSpacing: number;
  /** Space between hierarchy levels/ranks */
  rankSpacing: number;
  /** Horizontal margin from canvas edge */
  marginX: number;
  /** Vertical margin from canvas edge */
  marginY: number;
}

/**
 * Complete layout configuration.
 */
export interface LayoutConfig {
  /** Which layout algorithm to use */
  algorithm: LayoutAlgorithm;
  /** Direction for hierarchical layouts */
  direction: LayoutDirection;
  /** Spacing parameters */
  spacing: LayoutSpacing;
}

/**
 * Result returned by layout engines.
 */
export interface LayoutResult {
  nodes: Node[];
  edges: Edge[];
}

/**
 * Interface that all layout engines must implement.
 * This allows for a consistent API across different layout algorithms.
 */
export interface LayoutEngine {
  /** Algorithm identifier */
  name: LayoutAlgorithm;
  /** Human-readable display name */
  displayName: string;
  /** Whether the layout runs asynchronously (e.g., ELK uses web workers) */
  isAsync: boolean;
  /**
   * Apply the layout algorithm to nodes and edges.
   * @param nodes - React Flow nodes to position
   * @param edges - React Flow edges for connectivity info
   * @param schema - Database schema for additional context (column counts, etc.)
   * @param config - Layout configuration
   * @returns Promise resolving to positioned nodes and edges
   */
  apply(
    nodes: Node[],
    edges: Edge[],
    schema: SchemaSnapshot | null,
    config: LayoutConfig
  ): Promise<LayoutResult>;
  /**
   * Get the default spacing configuration for this algorithm.
   * Different algorithms may have different optimal defaults.
   */
  getDefaultSpacing(): LayoutSpacing;
}

/**
 * Metadata about a layout engine for UI display.
 */
export interface LayoutEngineInfo {
  name: LayoutAlgorithm;
  displayName: string;
  description: string;
  isAsync: boolean;
  supportsDirection: boolean;
}
