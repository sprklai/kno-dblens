import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import type {
  SchemaFilter,
  SchemaSnapshot,
  TableDetails,
} from "@/types/schema";

import { cacheSchema, getCachedSchema, isSchemaStale } from "@/lib/store";

// Schema loading timeout in milliseconds (30 seconds)
const SCHEMA_LOADING_TIMEOUT = 30000;

// Time after which cached schema is considered stale (24 hours)
const STALE_AFTER = 24 * 60 * 60 * 1000;

interface SchemaState {
  // Schema data
  schema: SchemaSnapshot | null;
  selectedTableName: string | null;
  selectedTableDetails: TableDetails | null;

  // UI state
  searchQuery: string;
  filter: SchemaFilter;
  expandedTables: Set<string>;
  isLoading: boolean;
  error: string | null;

  // Cache state
  isOffline: boolean;
  lastSchemaSource: "backend" | "cache" | null;
  cachedAt: number | null;
  offlineNotice: string | null;
  staleFlag: boolean;

  // Actions
  loadSchema: (workspaceId: string) => Promise<void>;
  selectTable: (tableName: string, workspaceId: string) => Promise<void>;
  clearSelection: () => void;
  setSearchQuery: (query: string) => void;
  setFilter: (filter: Partial<SchemaFilter>) => void;
  toggleTableExpanded: (tableName: string) => void;
  expandAll: () => void;
  collapseAll: () => void;
  refreshSchema: (workspaceId: string) => Promise<void>;
  clearError: () => void;
  cancelLoading: () => void;
  getCacheStaleness: (
    workspaceId: string
  ) => Promise<"fresh" | "stale" | "very-stale" | null>;
}

// Helper function to fetch schema from backend (blocking)
async function fetchSchemaFromBackend(
  workspaceId: string,
  setCallback: (partial: Partial<SchemaState>) => void
): Promise<void> {
  // Create a timeout promise
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => {
      reject(
        new Error(
          `Database analysis timed out after ${SCHEMA_LOADING_TIMEOUT / 1000} seconds. ` +
            "The database may be too large or the connection may be slow. " +
            "Try again or check your database connection."
        )
      );
    }, SCHEMA_LOADING_TIMEOUT);
  });

  // Race between the actual schema loading and the timeout
  const schema = await Promise.race([
    invoke<SchemaSnapshot>("get_schema_metadata_command", {
      workspaceId,
    }),
    timeoutPromise,
  ]);

  // Cache the successfully loaded schema
  try {
    const fingerprint = JSON.stringify({
      tableCount: schema.tables.length,
      columnCount: schema.columns.length,
      relationshipCount: schema.relationships.length,
    });
    await cacheSchema(workspaceId, schema, fingerprint);
  } catch (cacheError) {
    // Don't fail if caching fails, just log it
    console.error("Failed to cache schema:", cacheError);
  }

  setCallback({
    schema,
    isLoading: false,
    selectedTableName: null,
    selectedTableDetails: null,
    isOffline: false,
    lastSchemaSource: "backend",
    cachedAt: Date.now(),
    staleFlag: false,
  });
}

// Helper function to revalidate schema in background (non-blocking)
async function revalidateSchemaInBackground(
  workspaceId: string
): Promise<void> {
  try {
    const freshSchema = await invoke<SchemaSnapshot>(
      "get_schema_metadata_command",
      {
        workspaceId,
      }
    );

    // Cache the fresh schema
    try {
      const fingerprint = JSON.stringify({
        tableCount: freshSchema.tables.length,
        columnCount: freshSchema.columns.length,
        relationshipCount: freshSchema.relationships.length,
      });
      await cacheSchema(workspaceId, freshSchema, fingerprint);
    } catch (cacheError) {
      console.error("Failed to cache fresh schema:", cacheError);
    }

    // Update store with fresh data
    useSchemaStore.setState({
      schema: freshSchema,
      staleFlag: false,
      lastSchemaSource: "backend",
      cachedAt: Date.now(),
    });
  } catch (error) {
    // Background refresh failed - cached data still valid
    console.warn("Background schema refresh failed:", error);
    // Don't update state on failure - keep showing cached data
  }
}

export const useSchemaStore = create<SchemaState>((set, get) => ({
  // Initial state
  schema: null,
  selectedTableName: null,
  selectedTableDetails: null,
  searchQuery: "",
  filter: {
    query: "",
    entityTypes: ["table", "view", "index"],
    onlyWithRelationships: false,
  },
  expandedTables: new Set<string>(),
  isLoading: false,
  error: null,
  isOffline: false,
  lastSchemaSource: null,
  cachedAt: null,
  offlineNotice: null,
  staleFlag: false,

  // Load schema metadata for a workspace (with stale-while-revalidate)
  loadSchema: async (workspaceId: string) => {
    set({ isLoading: true, error: null, offlineNotice: null });

    try {
      // Check cache first (instant)
      const cached = await getCachedSchema(workspaceId);
      const isStale = cached ? await isSchemaStale(workspaceId) : false;
      const cacheAge = cached ? Date.now() - cached.cachedAt : Infinity;
      const shouldRevalidate = isStale || cacheAge > STALE_AFTER;

      if (cached) {
        // Return cached data immediately (SWR pattern)
        set({
          schema: cached.schema,
          isLoading: false,
          selectedTableName: null,
          selectedTableDetails: null,
          isOffline: false,
          lastSchemaSource: "cache",
          cachedAt: cached.cachedAt,
          staleFlag: shouldRevalidate,
        });

        // Revalidate in background if stale
        if (shouldRevalidate) {
          // Fire-and-forget background refresh
          revalidateSchemaInBackground(workspaceId);
        }

        return;
      }

      // No cache - fetch from backend (blocking)
      await fetchSchemaFromBackend(workspaceId, set);
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
        isOffline: false,
        lastSchemaSource: null,
        cachedAt: null,
        staleFlag: false,
      });
      throw error;
    }
  },

  // Select a table and load its details
  selectTable: async (tableName: string, workspaceId: string) => {
    const { schema } = get();
    if (!schema) return;

    set({ isLoading: true, error: null });
    try {
      const tableDetails = await invoke<TableDetails>(
        "get_table_details_command",
        {
          workspaceId,
          tableName,
        }
      );

      set({
        selectedTableName: tableName,
        selectedTableDetails: tableDetails,
        isLoading: false,
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  // Clear table selection
  clearSelection: () => {
    set({
      selectedTableName: null,
      selectedTableDetails: null,
    });
  },

  // Set search query
  setSearchQuery: (query: string) => {
    set((state) => ({
      searchQuery: query,
      filter: {
        ...state.filter,
        query,
      },
    }));
  },

  // Update filter
  setFilter: (filterUpdate: Partial<SchemaFilter>) => {
    set((state) => ({
      filter: {
        ...state.filter,
        ...filterUpdate,
      },
    }));
  },

  // Toggle table expanded state
  toggleTableExpanded: (tableName: string) => {
    set((state) => {
      const newExpanded = new Set(state.expandedTables);
      if (newExpanded.has(tableName)) {
        newExpanded.delete(tableName);
      } else {
        newExpanded.add(tableName);
      }
      return { expandedTables: newExpanded };
    });
  },

  // Expand all tables
  expandAll: () => {
    const { schema } = get();
    if (!schema) return;

    const allTableNames = new Set(schema.tables.map((t) => t.name));
    set({ expandedTables: allTableNames });
  },

  // Collapse all tables
  collapseAll: () => {
    set({ expandedTables: new Set<string>() });
  },

  // Refresh schema (reload from backend)
  refreshSchema: async (workspaceId: string) => {
    set({ isLoading: true, error: null, offlineNotice: null });

    // Create a timeout promise
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(
          new Error(
            `Database analysis timed out after ${SCHEMA_LOADING_TIMEOUT / 1000} seconds. ` +
              "The database may be too large or the connection may be slow. " +
              "Try again or check your database connection."
          )
        );
      }, SCHEMA_LOADING_TIMEOUT);
    });

    try {
      // Race between the actual schema loading and the timeout
      const refreshedSchema = await Promise.race([
        invoke<SchemaSnapshot>("get_schema_metadata_command", {
          workspaceId,
        }),
        timeoutPromise,
      ]);

      // Update cache with fresh schema
      try {
        const fingerprint = JSON.stringify({
          tableCount: refreshedSchema.tables.length,
          columnCount: refreshedSchema.columns.length,
          relationshipCount: refreshedSchema.relationships.length,
        });
        await cacheSchema(workspaceId, refreshedSchema, fingerprint);
      } catch (cacheError) {
        // Don't fail if caching fails, just log it
        console.error("Failed to cache refreshed schema:", cacheError);
      }

      set({
        schema: refreshedSchema,
        isLoading: false,
        isOffline: false,
        lastSchemaSource: "backend",
        cachedAt: Date.now(),
        offlineNotice: null,
        staleFlag: false,
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  // Clear error
  clearError: () => set({ error: null }),

  // Get cache staleness for a workspace
  getCacheStaleness: async (
    workspaceId: string
  ): Promise<"fresh" | "stale" | "very-stale" | null> => {
    try {
      const cachedEntry = await getCachedSchema(workspaceId);
      if (!cachedEntry) {
        return null;
      }

      const now = Date.now();
      const ageMs = now - cachedEntry.cachedAt;
      const ageHours = ageMs / (1000 * 60 * 60);

      if (ageHours < 1) {
        return "fresh";
      } else if (ageHours < 24) {
        return "stale";
      } else {
        return "very-stale";
      }
    } catch (error) {
      console.error("Failed to get cache staleness:", error);
      return null;
    }
  },

  // Cancel loading and reset loading state
  cancelLoading: () => {
    set({ isLoading: false, error: "Schema loading was cancelled." });
  },
}));
