/**
 * ERD module exports.
 *
 * The main integration point is ERDDispatcher, which automatically routes
 * to the appropriate ERD panel based on the database paradigm.
 */

// Main dispatcher - use this in the workspace route
export { ERDDispatcher } from "./ERDDispatcher";

// Document ERD components
export { DocumentERDPanel } from "./DocumentERDPanel";
export { DocumentCollectionNode } from "./DocumentCollectionNode";
export { DocumentERDControls } from "./DocumentERDControls";
export { DocumentERDEdge } from "./DocumentERDEdge";

// Settings components
export { ERDColorPicker } from "./ERDColorPicker";
export { ERDLayoutSettings } from "./ERDLayoutSettings";

// Shared utilities
export {
  applyDagreLayout,
  applyGridLayout,
  calculateOptimalSpacing,
  formatCacheTimestamp,
  getNodeDimensions,
  type LayoutConfig,
  type LayoutSpacing,
  type NodeDimensionConfig,
} from "./layout-utils";
