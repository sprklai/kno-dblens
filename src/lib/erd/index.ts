/**
 * ERD Layout Library
 *
 * Provides configurable layout algorithms for ERD diagrams.
 */

// Types
export type {
  LayoutAlgorithm,
  LayoutConfig,
  LayoutDirection,
  LayoutEngine,
  LayoutEngineInfo,
  LayoutResult,
  LayoutSpacing,
} from "./types";

// Layout engine factory and utilities
export {
  applyLayout,
  createDefaultLayoutConfig,
  getAvailableLayoutEngines,
  getDefaultSpacing,
  getLayoutEngine,
} from "./layout-engine";

// Individual layout engines (for direct access if needed)
export { dagreLayoutEngine } from "./layouts/dagre-layout";
export { elkLayoutEngine } from "./layouts/elk-layout";
export { forceLayoutEngine } from "./layouts/force-layout";
export { gridLayoutEngine } from "./layouts/grid-layout";

// Utility functions
export {
  calculateOptimalSpacing,
  getNodeDimensions,
} from "./layouts/dagre-layout";
