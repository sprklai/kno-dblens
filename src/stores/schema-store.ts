import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import type {
  SchemaFilter,
  SchemaSnapshot,
  TableDetails,
} from "@/types/schema";
import {
  cacheSchema,
  getCachedSchema,
} from "@/lib/store";

// Schema loading timeout in milliseconds (30 seconds)
const SCHEMA_LOADING_TIMEOUT = 30000;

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
  getCacheStaleness: (workspaceId: string) => Promise<"fresh" | "stale" | "very-stale" | null>;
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

  // Load schema metadata for a workspace
  loadSchema: async (workspaceId: string) => {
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
      // First tier: Try to load from backend
      let schema: SchemaSnapshot;
      let source: "backend" | "cache";
      let cachedAt: number | null = null;

      try {
        schema = await Promise.race([
          invoke<SchemaSnapshot>("get_schema_metadata_command", {
            workspaceId,
          }),
          timeoutPromise,
        ]);
        source = "backend";

        // Cache the successfully loaded schema
        try {
          // Generate a simple fingerprint from the schema
          const fingerprint = JSON.stringify({
            tableCount: schema.tables.length,
            columnCount: schema.columns.length,
            relationshipCount: schema.relationships.length,
          });
          await cacheSchema(workspaceId, schema, fingerprint);
          cachedAt = Date.now();
        } catch (cacheError) {
          // Don't fail if caching fails, just log it
          console.error("Failed to cache schema:", cacheError);
          cachedAt = Date.now();
        }
      } catch (backendError) {
        // Second tier: Fall back to cache
        console.warn("Backend failed, trying cache:", backendError);

        try {
          const cachedEntry = await getCachedSchema(workspaceId);
          if (!cachedEntry) {
            throw new Error("No cached schema found");
          }
          schema = cachedEntry.schema;
          source = "cache";
          cachedAt = cachedEntry.cachedAt;

          // Set offline notice
          set({
            offlineNotice: "Using cached schema - database connection unavailable",
          });
        } catch (cacheError) {
          // Third tier: Both failed
          const errorMessage =
            backendError instanceof Error
              ? backendError.message
              : String(backendError);
          throw new Error(
            `Failed to load schema from backend and cache: ${errorMessage}`
          );
        }
      }

      set({
        schema,
        isLoading: false,
        selectedTableName: null,
        selectedTableDetails: null,
        isOffline: source === "cache",
        lastSchemaSource: source,
        cachedAt,
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
        isOffline: false,
        lastSchemaSource: null,
        cachedAt: null,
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
