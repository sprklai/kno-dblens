/**
 * Online status utility.
 *
 * This module provides a consistent way to check online status across the application.
 * It combines browser online status with backend connection status from the workspace store.
 *
 * This is defined in lib/ rather than hooks/ to avoid circular dependencies when used
 * in Zustand stores (stores cannot import React hooks).
 */

import { useWorkspaceStore } from "@/stores/workspace-store";

export interface OnlineStatus {
  /** Combined online status (browser online AND backend connected) */
  isOnline: boolean;
  /** Browser's navigator.onLine status */
  isBrowserOnline: boolean;
  /** Backend connection status (connected to database) */
  isBackendOnline: boolean;
  /** Detailed connection status */
  connectionStatus: "connected" | "disconnected" | "connecting";
}

/**
 * Get the current online status.
 *
 * Combines browser online status with backend connection status.
 * Safe to call from Zustand stores (doesn't use React hooks).
 *
 * @returns Online status object with detailed connection information
 */
export function getOnlineStatus(): OnlineStatus {
  const workspaceState = useWorkspaceStore.getState();

  const isBrowserOnline = typeof navigator !== "undefined" && navigator.onLine;
  const isBackendOnline = workspaceState.connectionStatus === "connected";

  return {
    isOnline: isBrowserOnline && isBackendOnline,
    isBrowserOnline,
    isBackendOnline,
    connectionStatus: workspaceState.connectionStatus,
  };
}
