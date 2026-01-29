/**
 * Overview store for database statistics and summary information.
 *
 * This store manages the database overview data including table counts,
 * relationship counts, and database type information. It integrates with
 * the cache service for offline-first capabilities.
 */

import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import type { Workspace } from "@/types/workspace";

import { cacheService, type DatabaseType } from "@/lib/cache-service";
import { useWorkspaceStore } from "@/stores/workspace-store";

/**
 * Get online status without importing from hooks to avoid circular dependency
 */
function getOnlineStatus(): {
  isOnline: boolean;
  isBrowserOnline: boolean;
  isBackendOnline: boolean;
  connectionStatus: "connected" | "disconnected" | "connecting";
} {
  const workspaceState = useWorkspaceStore.getState();
  return {
    isOnline:
      navigator.onLine && workspaceState.connectionStatus === "connected",
    isBrowserOnline: navigator.onLine,
    isBackendOnline: workspaceState.connectionStatus === "connected",
    connectionStatus: workspaceState.connectionStatus,
  };
}

/**
 * Database overview statistics
 */
export interface DatabaseOverview {
  /** Number of tables in the database */
  tableCount: number;
  /** Number of views in the database */
  viewCount: number;
  /** Number of relationships/foreign keys */
  relationshipCount: number;
  /** Database type (sqlite, postgresql, mysql) */
  databaseType: DatabaseType;
  /** Total number of columns across all tables */
  columnCount: number;
  /** Last time the database was analyzed (Unix timestamp) */
  lastAnalyzed: number;
  /** Size of the database in bytes (if available) */
  databaseSize?: number;
  /** Database version (if available) */
  databaseVersion?: string;
}

interface OverviewState {
  // Data
  overview: DatabaseOverview | null;

  // UI state
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  isOffline: boolean;
  lastFetchTime: number | null;

  // Actions
  loadOverview: (workspaceId: string) => Promise<void>;
  refreshOverview: (workspaceId: string) => Promise<void>;
  clearOverview: () => void;
  clearError: () => void;
}

export const useOverviewStore = create<OverviewState>((set, get) => ({
  // Initial state
  overview: null,
  isLoading: false,
  isRefreshing: false,
  error: null,
  isOffline: false,
  lastFetchTime: null,

  // Load overview (passive cache - only reads, doesn't auto-refresh)
  loadOverview: async (workspaceId: string) => {
    set({ isLoading: true, error: null });

    try {
      const { isOnline } = getOnlineStatus();

      // Try to load from cache first (instant)
      const cacheKey = cacheService.generateKey({
        workspaceId,
        cacheType: "overview",
      });

      const cached = await cacheService.get<DatabaseOverview>(cacheKey);

      if (cached) {
        // Return cached data immediately - PASSIVE, no background refresh
        set({
          overview: cached.data,
          isOffline: !isOnline,
          lastFetchTime: cached.metadata.createdAt,
          isLoading: false,
        });

        // If offline, set offline flag
        if (!isOnline) {
          set({ isOffline: true });
        }

        // PASSIVE: Don't auto-refresh - let user explicitly call refreshOverview()
        return;
      }

      // No cache - fetch from backend
      await get().refreshOverview(workspaceId);
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
        isOffline: false,
      });
      throw error;
    }
  },

  // Refresh overview from backend
  refreshOverview: async (workspaceId: string) => {
    const { overview } = get();
    const wasAlreadyLoaded = overview !== null;

    set({
      isRefreshing: wasAlreadyLoaded,
      isLoading: !wasAlreadyLoaded,
      error: null,
    });

    try {
      // Get database type from workspace store
      const workspaces = useWorkspaceStore.getState().workspaces;
      const workspace = workspaces.find((ws) => ws.id === workspaceId) as
        | Workspace
        | undefined;
      const databaseType: DatabaseType =
        workspace?.database_type.toLowerCase() as DatabaseType;

      // Invoke backend command to get overview
      const overviewData = await invoke<DatabaseOverview>(
        "get_database_overview_command",
        { workspaceId }
      );

      // Cache the overview
      const cacheKey = cacheService.generateKey({
        workspaceId,
        cacheType: "overview",
      });

      await cacheService.set(cacheKey, overviewData, {
        workspaceId,
        databaseType,
        cacheType: "OVERVIEW",
      });

      set({
        overview: overviewData,
        isOffline: false,
        lastFetchTime: Date.now(),
        isRefreshing: false,
        isLoading: false,
      });
    } catch (error) {
      // If backend fetch fails and we have cached data, keep showing it with offline flag
      const { overview: cachedOverview } = get();
      if (cachedOverview) {
        set({
          isOffline: true,
          isRefreshing: false,
          isLoading: false,
          error: error instanceof Error ? error.message : String(error),
        });
      } else {
        set({
          error: error instanceof Error ? error.message : String(error),
          isOffline: false,
          isRefreshing: false,
          isLoading: false,
        });
        throw error;
      }
    }
  },

  // Clear overview
  clearOverview: () => {
    set({
      overview: null,
      isOffline: false,
      lastFetchTime: null,
    });
  },

  // Clear error
  clearError: () => set({ error: null }),
}));

/**
 * Selectors for derived state
 */
export const selectIsStale = (state: OverviewState): boolean => {
  if (!state.lastFetchTime) return true;

  const STALE_AFTER = 60 * 60 * 1000; // 1 hour
  const age = Date.now() - state.lastFetchTime;

  return age > STALE_AFTER;
};

export const selectAge = (state: OverviewState): number | null => {
  if (!state.lastFetchTime) return null;
  return Date.now() - state.lastFetchTime;
};
