/**
 * ERD Settings Store
 *
 * Manages user preferences for ERD layout, colors, and display options.
 * Persists settings to localStorage for cross-session consistency.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type {
  LayoutAlgorithm,
  LayoutConfig,
  LayoutDirection,
  LayoutSpacing,
} from "@/lib/erd/types";

import { getDefaultSpacing } from "@/lib/erd/layout-engine";

/**
 * How node colors are determined.
 * - default: All nodes use the same color
 * - by-table-type: Different colors for tables vs views
 * - by-schema: Different colors per database schema (public, etc.)
 * - custom: User-defined color
 */
export type NodeColorMode =
  | "default"
  | "by-table-type"
  | "by-schema"
  | "custom";

/**
 * How edge colors are determined.
 * - default: Primary color for all edges
 * - by-relationship: Different colors by relationship type (1:1, 1:N, etc.)
 * - by-explicit: Different colors for explicit FK vs inferred relationships
 * - custom: User-defined color
 */
export type EdgeColorMode =
  | "default"
  | "by-relationship"
  | "by-explicit"
  | "custom";

/**
 * Color configuration for ERD elements.
 */
export interface ERDColorSettings {
  // Node colors
  nodeColorMode: NodeColorMode;
  nodeTableColor: string;
  nodeViewColor: string;
  nodeCustomColor: string;

  // Edge colors
  edgeColorMode: EdgeColorMode;
  edgeExplicitColor: string;
  edgeInferredColor: string;
  edgeCustomColor: string;

  // Relationship type colors (for by-relationship mode)
  edgeOneToOneColor: string;
  edgeOneToManyColor: string;
  edgeManyToOneColor: string;
  edgeManyToManyColor: string;
}

/**
 * Edge type for ReactFlow edges.
 * - default: Bezier curves (ReactFlow default)
 * - smoothstep: Right-angle connections with rounded corners
 */
export type EdgeType = "default" | "smoothstep";

/**
 * Display settings for ERD visualization.
 */
export interface ERDDisplaySettings {
  showMinimap: boolean;
  showLegend: boolean;
  animateEdges: boolean;
  showEdgeLabels: boolean;
  edgeType: EdgeType;
}

/**
 * Complete ERD settings state.
 */
export interface ERDSettings {
  layout: LayoutConfig;
  colors: ERDColorSettings;
  display: ERDDisplaySettings;
}

/**
 * Actions for updating ERD settings.
 */
interface ERDSettingsActions {
  // Layout actions
  setLayoutAlgorithm: (algorithm: LayoutAlgorithm) => void;
  setLayoutDirection: (direction: LayoutDirection) => void;
  setLayoutSpacing: (spacing: Partial<LayoutSpacing>) => void;
  resetLayoutSpacing: () => void;

  // Color actions
  setNodeColorMode: (mode: NodeColorMode) => void;
  setNodeTableColor: (color: string) => void;
  setNodeViewColor: (color: string) => void;
  setNodeCustomColor: (color: string) => void;
  setEdgeColorMode: (mode: EdgeColorMode) => void;
  setEdgeExplicitColor: (color: string) => void;
  setEdgeInferredColor: (color: string) => void;
  setEdgeCustomColor: (color: string) => void;
  setRelationshipColor: (
    type: "oneToOne" | "oneToMany" | "manyToOne" | "manyToMany",
    color: string
  ) => void;

  // Display actions
  setShowMinimap: (show: boolean) => void;
  setShowLegend: (show: boolean) => void;
  setAnimateEdges: (animate: boolean) => void;
  setShowEdgeLabels: (show: boolean) => void;
  setEdgeType: (type: EdgeType) => void;

  // Bulk actions
  resetColors: () => void;
  resetDisplay: () => void;
  resetAll: () => void;
}

type ERDSettingsStore = ERDSettings & ERDSettingsActions;

/**
 * Default color settings using OKLCH-friendly HSL values.
 */
const DEFAULT_COLORS: ERDColorSettings = {
  nodeColorMode: "default",
  nodeTableColor: "hsl(var(--card))",
  nodeViewColor: "hsl(215 20% 65%)",
  nodeCustomColor: "hsl(200 80% 60%)",

  edgeColorMode: "by-explicit",
  // Use actual color values for SVG compatibility (CSS variables don't work in SVG inline styles)
  edgeExplicitColor: "#3b82f6", // blue-500
  edgeInferredColor: "#9ca3af", // gray-400
  edgeCustomColor: "#0ea5e9", // sky-500

  edgeOneToOneColor: "#22c55e", // green-500
  edgeOneToManyColor: "#3b82f6", // blue-500
  edgeManyToOneColor: "#a855f7", // purple-500
  edgeManyToManyColor: "#f97316", // orange-500
};

/**
 * Default display settings.
 */
const DEFAULT_DISPLAY: ERDDisplaySettings = {
  showMinimap: true,
  showLegend: true,
  animateEdges: true,
  showEdgeLabels: true,
  edgeType: "smoothstep",
};

/**
 * Default layout configuration.
 */
const DEFAULT_LAYOUT: LayoutConfig = {
  algorithm: "dagre",
  direction: "LR",
  spacing: getDefaultSpacing("dagre"),
};

/**
 * ERD Settings Store
 */
export const useERDSettingsStore = create<ERDSettingsStore>()(
  persist(
    (set, get) => ({
      // Initial state
      layout: DEFAULT_LAYOUT,
      colors: DEFAULT_COLORS,
      display: DEFAULT_DISPLAY,

      // Layout actions
      setLayoutAlgorithm: (algorithm) => {
        const newSpacing = getDefaultSpacing(algorithm);
        set({
          layout: {
            ...get().layout,
            algorithm,
            spacing: newSpacing,
          },
        });
      },

      setLayoutDirection: (direction) => {
        set({
          layout: {
            ...get().layout,
            direction,
          },
        });
      },

      setLayoutSpacing: (spacing) => {
        set({
          layout: {
            ...get().layout,
            spacing: {
              ...get().layout.spacing,
              ...spacing,
            },
          },
        });
      },

      resetLayoutSpacing: () => {
        const algorithm = get().layout.algorithm;
        set({
          layout: {
            ...get().layout,
            spacing: getDefaultSpacing(algorithm),
          },
        });
      },

      // Color actions
      setNodeColorMode: (mode) => {
        set({
          colors: {
            ...get().colors,
            nodeColorMode: mode,
          },
        });
      },

      setNodeTableColor: (color) => {
        set({
          colors: {
            ...get().colors,
            nodeTableColor: color,
          },
        });
      },

      setNodeViewColor: (color) => {
        set({
          colors: {
            ...get().colors,
            nodeViewColor: color,
          },
        });
      },

      setNodeCustomColor: (color) => {
        set({
          colors: {
            ...get().colors,
            nodeCustomColor: color,
          },
        });
      },

      setEdgeColorMode: (mode) => {
        set({
          colors: {
            ...get().colors,
            edgeColorMode: mode,
          },
        });
      },

      setEdgeExplicitColor: (color) => {
        set({
          colors: {
            ...get().colors,
            edgeExplicitColor: color,
          },
        });
      },

      setEdgeInferredColor: (color) => {
        set({
          colors: {
            ...get().colors,
            edgeInferredColor: color,
          },
        });
      },

      setEdgeCustomColor: (color) => {
        set({
          colors: {
            ...get().colors,
            edgeCustomColor: color,
          },
        });
      },

      setRelationshipColor: (type, color) => {
        const colorKey = {
          oneToOne: "edgeOneToOneColor",
          oneToMany: "edgeOneToManyColor",
          manyToOne: "edgeManyToOneColor",
          manyToMany: "edgeManyToManyColor",
        }[type] as keyof ERDColorSettings;

        set({
          colors: {
            ...get().colors,
            [colorKey]: color,
          },
        });
      },

      // Display actions
      setShowMinimap: (showMinimap) => {
        set({
          display: {
            ...get().display,
            showMinimap,
          },
        });
      },

      setShowLegend: (showLegend) => {
        set({
          display: {
            ...get().display,
            showLegend,
          },
        });
      },

      setAnimateEdges: (animateEdges) => {
        set({
          display: {
            ...get().display,
            animateEdges,
          },
        });
      },

      setShowEdgeLabels: (showEdgeLabels) => {
        set({
          display: {
            ...get().display,
            showEdgeLabels,
          },
        });
      },

      setEdgeType: (edgeType) => {
        set({
          display: {
            ...get().display,
            edgeType,
          },
        });
      },

      // Bulk actions
      resetColors: () => {
        set({ colors: DEFAULT_COLORS });
      },

      resetDisplay: () => {
        set({ display: DEFAULT_DISPLAY });
      },

      resetAll: () => {
        set({
          layout: DEFAULT_LAYOUT,
          colors: DEFAULT_COLORS,
          display: DEFAULT_DISPLAY,
        });
      },
    }),
    {
      name: "erd-settings-storage",
      version: 2,
      // Migrate from v1 (CSS variable colors) to v2 (hex colors)
      migrate: (persistedState, version) => {
        if (version === 1) {
          // Reset colors to defaults since v1 used CSS variables that don't work in SVG
          return {
            ...(persistedState as ERDSettings),
            colors: DEFAULT_COLORS,
          };
        }
        return persistedState as ERDSettings;
      },
    }
  )
);
