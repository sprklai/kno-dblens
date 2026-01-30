/**
 * Insights store for AI-generated database insights and analysis.
 *
 * This store manages insights about database patterns, anomalies,
 * optimization opportunities, and recommendations. It integrates with
 * the cache service for offline-first capabilities.
 */

import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import type { Workspace } from "@/types/workspace";

import { cacheService, type DatabaseType } from "@/lib/cache-service";
import { KeychainStorage } from "@/lib/keychain-storage";
import { getVerbosity } from "@/lib/settings";
import { getVercelProvider, useLLMStore } from "@/stores/llm";
import { useWorkspaceStore } from "@/stores/workspace-store";

/**
 * Get online status without importing from hooks to avoid circular dependency
 */
function getOnlineStatus(): {
  isOnline: boolean;
  connectionStatus: "connected" | "disconnected" | "connecting";
} {
  const workspaceState = useWorkspaceStore.getState();
  return {
    isOnline:
      typeof navigator !== "undefined" &&
      navigator.onLine &&
      workspaceState.connectionStatus === "connected",
    connectionStatus: workspaceState.connectionStatus,
  };
}

/**
 * Insight type enumeration
 */
export type InsightType =
  | "pattern"
  | "anomaly"
  | "optimization"
  | "relationship"
  | "security"
  | "performance";

/**
 * Database insight
 */
export interface DatabaseInsight {
  /** Unique identifier for this insight */
  id: string;
  /** Type of insight */
  type: InsightType;
  /** Title of the insight */
  title: string;
  /** Detailed description */
  description: string;
  /** Confidence score (0-1) */
  confidence: number;
  /** Severity level (for anomalies) */
  severity?: "low" | "medium" | "high" | "critical";
  /** Related table names */
  relatedTables: string[];
  /** Related column names */
  relatedColumns?: string[];
  /** Suggested actions (for optimizations) */
  suggestions?: string[];
  /** Evidence/supporting data */
  evidence: string[];
  /** When this insight was generated */
  createdAt: number;
}

/**
 * Insights summary
 */
export interface InsightsSummary {
  /** Total number of insights */
  totalCount: number;
  /** Count by insight type */
  countsByType: Record<InsightType, number>;
  /** Count by severity */
  countsBySeverity: Record<string, number>;
  /** High-priority insights */
  highPriorityCount: number;
}

interface InsightsState {
  // Data
  insights: DatabaseInsight[];
  summary: InsightsSummary | null;

  // UI state
  isLoading: boolean;
  isGenerating: boolean;
  isOffline: boolean;
  error: string | null;
  lastGeneratedAt: number | null;

  // Filters
  selectedTypes: InsightType[];
  selectedSeverities: string[];

  // Workspace tracking (internal)
  _currentWorkspaceId: string | null;

  // Actions
  loadInsights: (workspaceId: string) => Promise<void>;
  generateInsights: (workspaceId: string) => Promise<void>;
  refreshInsights: (workspaceId: string) => Promise<void>;
  dismissInsight: (insightId: string) => void;
  setSelectedTypes: (types: InsightType[]) => void;
  setSelectedSeverities: (severities: string[]) => void;
  clearState: () => void;
  clearError: () => void;
}

export const useInsightsStore = create<InsightsState>((set, get) => ({
  // Initial state
  insights: [],
  summary: null,
  isLoading: false,
  isGenerating: false,
  isOffline: false,
  error: null,
  lastGeneratedAt: null,
  selectedTypes: [],
  selectedSeverities: [],
  _currentWorkspaceId: null,

  // Load insights (passive cache - only reads, doesn't auto-refresh)
  loadInsights: async (workspaceId: string) => {
    set({ isLoading: true, error: null });

    try {
      const { isOnline } = getOnlineStatus();

      // Try to load from cache first (instant)
      const cacheKey = cacheService.generateKey({
        workspaceId,
        cacheType: "insights",
      });

      const cached = await cacheService.get<{
        insights: DatabaseInsight[];
        summary: InsightsSummary;
      }>(cacheKey);

      if (cached) {
        // Return cached data immediately - PASSIVE, no background refresh
        set({
          insights: cached.data.insights,
          summary: cached.data.summary,
          isOffline: !isOnline,
          lastGeneratedAt: cached.metadata.createdAt,
          isLoading: false,
        });

        // If offline, set offline flag
        if (!isOnline) {
          set({ isOffline: true });
        }

        // PASSIVE: Don't auto-refresh - let user explicitly call generateInsights() or refreshInsights()
        return;
      }

      // No cache - generate new insights
      await get().generateInsights(workspaceId);
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
        isOffline: false,
      });
      throw error;
    }
  },

  // Generate new insights using AI
  generateInsights: async (workspaceId: string) => {
    set({ isGenerating: true, error: null });

    try {
      // Get API key from Keychain
      const providerId = getVercelProvider();
      const apiKey = await KeychainStorage.getApiKey(providerId);
      const config = useLLMStore.getState().config;
      const model = config?.modelId || "openai/gpt-4o";
      const verbosity = await getVerbosity();

      // Get database type from workspace
      const workspaces = useWorkspaceStore.getState().workspaces;
      const workspace = workspaces.find((ws) => ws.id === workspaceId) as
        | Workspace
        | undefined;
      const databaseType: DatabaseType =
        workspace?.database_type.toLowerCase() as DatabaseType;

      // Invoke backend command to generate insights
      const result = await invoke<{
        insights: DatabaseInsight[];
        summary: InsightsSummary;
      }>("generate_insights_command", {
        workspaceId,
        providerId,
        modelId: model,
        apiKey,
        verbosity,
      });

      // Cache the insights
      const cacheKey = cacheService.generateKey({
        workspaceId,
        cacheType: "insights",
      });

      await cacheService.set(cacheKey, result, {
        workspaceId,
        databaseType,
        cacheType: "INSIGHTS",
      });

      set({
        insights: result.insights,
        summary: result.summary,
        isOffline: false,
        lastGeneratedAt: Date.now(),
        isGenerating: false,
      });
    } catch (error) {
      // If generation fails and we have cached data, keep showing it with offline flag
      const { insights: cachedInsights } = get();
      if (cachedInsights.length > 0) {
        set({
          isOffline: true,
          isGenerating: false,
          error: error instanceof Error ? error.message : String(error),
        });
      } else {
        set({
          error: error instanceof Error ? error.message : String(error),
          isOffline: false,
          isGenerating: false,
        });
        throw error;
      }
    }
  },

  // Refresh insights from backend
  refreshInsights: async (workspaceId: string) => {
    const { insights } = get();
    const wasAlreadyLoaded = insights.length > 0;

    set({
      isGenerating: wasAlreadyLoaded,
      isLoading: !wasAlreadyLoaded,
      error: null,
    });

    try {
      await get().generateInsights(workspaceId);
    } catch (error) {
      set({
        isGenerating: false,
        isLoading: false,
      });
      throw error;
    }
  },

  // Dismiss an insight
  dismissInsight: (insightId: string) => {
    set((state) => ({
      insights: state.insights.filter((insight) => insight.id !== insightId),
    }));
  },

  // Set selected types filter
  setSelectedTypes: (types: InsightType[]) => {
    set({ selectedTypes: types });
  },

  // Set selected severities filter
  setSelectedSeverities: (severities: string[]) => {
    set({ selectedSeverities: severities });
  },

  // Clear all state (used when switching workspaces)
  clearState: () => {
    set({
      insights: [],
      summary: null,
      isLoading: false,
      isGenerating: false,
      isOffline: false,
      error: null,
      lastGeneratedAt: null,
      selectedTypes: [],
      selectedSeverities: [],
      _currentWorkspaceId: null,
    });
  },

  // Clear error
  clearError: () => set({ error: null }),
}));

/**
 * Selectors for derived state
 */
export const selectFilteredInsights = (
  state: InsightsState
): DatabaseInsight[] => {
  const { insights, selectedTypes, selectedSeverities } = state;

  return insights.filter((insight) => {
    // Filter by type
    if (selectedTypes.length > 0 && !selectedTypes.includes(insight.type)) {
      return false;
    }

    // Filter by severity
    if (
      selectedSeverities.length > 0 &&
      insight.severity &&
      !selectedSeverities.includes(insight.severity)
    ) {
      return false;
    }

    return true;
  });
};

export const selectHighPriorityInsights = (
  state: InsightsState
): DatabaseInsight[] => {
  return state.insights.filter(
    (insight) => insight.severity === "high" || insight.severity === "critical"
  );
};

export const selectIsStale = (state: InsightsState): boolean => {
  if (!state.lastGeneratedAt) return true;

  const STALE_AFTER = 60 * 60 * 1000; // 1 hour
  const age = Date.now() - state.lastGeneratedAt;

  return age > STALE_AFTER;
};
