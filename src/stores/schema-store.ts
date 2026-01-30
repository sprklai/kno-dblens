import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import type {
  CollectionDetails,
  SchemaFilter,
  SchemaSnapshot,
  TableDetails,
} from "@/types/schema";

import { cacheSchema, getCachedSchema, isSchemaStale } from "@/lib/store";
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

// Schema loading timeout in milliseconds (30 seconds)
const SCHEMA_LOADING_TIMEOUT = 30000;

// Time after which cached schema is considered stale (24 hours)
const STALE_AFTER = 24 * 60 * 60 * 1000;

interface SchemaState {
  // Schema data
  schema: SchemaSnapshot | null;
  selectedTableName: string | null;
  selectedTableDetails: TableDetails | null;

  // Document database (MongoDB) state
  selectedCollectionName: string | null;
  selectedCollectionDetails: CollectionDetails | null;

  // Workspace tracking
  _currentWorkspaceId: string | null;

  // UI state
  searchQuery: string;
  filter: SchemaFilter;
  expandedTables: Set<string>; // Works for both tables and collections
  isLoading: boolean;
  error: string | null;

  // Cache state
  isOffline: boolean;
  lastSchemaSource: "backend" | "cache" | null;
  cachedAt: number | null;
  offlineNotice: string | null;
  staleFlag: boolean;

  // Actions - Relational databases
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
  clearState: () => void;
  getCacheStaleness: (
    workspaceId: string
  ) => Promise<"fresh" | "stale" | "very-stale" | null>;

  // Actions - Document databases (MongoDB)
  selectCollection: (
    collectionName: string,
    workspaceId: string
  ) => Promise<void>;
  clearCollectionSelection: () => void;
}

// Get the default schema filter for a loaded schema
// Returns 'public' if it exists (standard for PostgreSQL), otherwise null (show all)
function getDefaultSchemaFilter(schema: SchemaSnapshot): string | null {
  const hasPublicSchema = schema.tables.some((t) => t.schema === "public");
  return hasPublicSchema ? "public" : null;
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

  // Set default schema filter (defaults to 'public' if it exists)
  const defaultSchema = getDefaultSchemaFilter(schema);

  setCallback({
    schema,
    isLoading: false,
    selectedTableName: null,
    selectedTableDetails: null,
    isOffline: false,
    lastSchemaSource: "backend",
    cachedAt: Date.now(),
    staleFlag: false,
    filter: {
      query: "",
      entityTypes: ["table", "view", "index"],
      onlyWithRelationships: false,
      selectedSchema: defaultSchema,
    },
  });
}

export const useSchemaStore = create<SchemaState>((set, get) => ({
  // Initial state
  schema: null,
  selectedTableName: null,
  selectedTableDetails: null,

  // Document database state
  selectedCollectionName: null,
  selectedCollectionDetails: null,

  _currentWorkspaceId: null,
  searchQuery: "",
  filter: {
    query: "",
    entityTypes: ["table", "view", "index"],
    onlyWithRelationships: false,
    selectedSchema: null, // null = show all schemas by default
  },
  expandedTables: new Set<string>(),
  isLoading: false,
  error: null,
  isOffline: false,
  lastSchemaSource: null,
  cachedAt: null,
  offlineNotice: null,
  staleFlag: false,

  // Load schema metadata for a workspace (passive cache - no auto-refresh)
  loadSchema: async (workspaceId: string) => {
    const currentWorkspaceId = get()._currentWorkspaceId;

    // If switching to a different workspace, clear all state first including filter
    if (currentWorkspaceId !== workspaceId) {
      set({
        isLoading: true,
        error: null,
        offlineNotice: null,
        schema: null,
        selectedTableName: null,
        selectedTableDetails: null,
        selectedCollectionName: null,
        selectedCollectionDetails: null,
        _currentWorkspaceId: workspaceId,
        expandedTables: new Set<string>(),
        // Reset filter to avoid old filter excluding tables from new workspace
        filter: {
          query: "",
          entityTypes: ["table", "view", "index"],
          onlyWithRelationships: false,
          selectedSchema: null, // Will be set properly when schema loads
        },
      });
    } else {
      // Same workspace - just clear schema-specific state
      set({
        isLoading: true,
        error: null,
        offlineNotice: null,
      });
    }

    try {
      const { isOnline } = getOnlineStatus();

      // Check legacy cache first (backward compatibility)
      const cached = await getCachedSchema(workspaceId);
      const isStale = cached ? await isSchemaStale(workspaceId) : false;
      const cacheAge = cached ? Date.now() - cached.cachedAt : Infinity;
      const shouldRevalidate = isStale || cacheAge > STALE_AFTER;

      if (cached) {
        // Set default schema filter (defaults to 'public' if it exists)
        const defaultSchema = getDefaultSchemaFilter(cached.schema);

        // Return cached data immediately
        set({
          schema: cached.schema,
          isLoading: false,
          selectedTableName: null,
          selectedTableDetails: null,
          isOffline: !isOnline,
          lastSchemaSource: "cache",
          cachedAt: cached.cachedAt,
          staleFlag: shouldRevalidate,
          filter: {
            query: "",
            entityTypes: ["table", "view", "index"],
            onlyWithRelationships: false,
            selectedSchema: defaultSchema,
          },
        });

        // If online and data is stale, auto-refresh in background
        // This implements "cache-then-refresh" pattern
        if (isOnline && shouldRevalidate) {
          // Background refresh - don't await, don't set isLoading
          fetchSchemaFromBackend(workspaceId, set).catch((err) => {
            // Silent fail for background refresh - cached data is already shown
            console.error("Background schema refresh failed:", err);
          });
        }

        return;
      }

      // No cache - check if we're online before fetching
      if (!isOnline) {
        set({
          error: "No cached schema available and offline",
          isLoading: false,
          isOffline: true,
          lastSchemaSource: null,
          cachedAt: null,
          staleFlag: false,
        });
        return;
      }

      // Fetch from backend (blocking)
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

  // Select a table and load its details (relational databases)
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
        // Clear any document selection
        selectedCollectionName: null,
        selectedCollectionDetails: null,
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

  // Clear table selection (relational)
  clearSelection: () => {
    set({
      selectedTableName: null,
      selectedTableDetails: null,
    });
  },

  // Clear collection selection (document)
  clearCollectionSelection: () => {
    set({
      selectedCollectionName: null,
      selectedCollectionDetails: null,
    });
  },

  // Select a collection and load its details (document databases like MongoDB)
  selectCollection: async (collectionName: string, workspaceId: string) => {
    const { schema } = get();
    if (!schema) return;

    set({ isLoading: true, error: null });
    try {
      const collectionDetails = await invoke<CollectionDetails>(
        "get_collection_details_command",
        {
          workspaceId,
          collectionName,
        }
      );

      set({
        selectedCollectionName: collectionName,
        selectedCollectionDetails: collectionDetails,
        // Clear any relational selection
        selectedTableName: null,
        selectedTableDetails: null,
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

  // Expand all tables/collections
  expandAll: () => {
    const { schema } = get();
    if (!schema) return;

    // For document databases, expand collections
    if (schema.paradigm === "document" && schema.collections) {
      const allCollectionNames = new Set(schema.collections.map((c) => c.name));
      set({ expandedTables: allCollectionNames });
    } else {
      // For relational databases, expand tables
      const allTableNames = new Set(schema.tables.map((t) => t.name));
      set({ expandedTables: allTableNames });
    }
  },

  // Collapse all tables
  collapseAll: () => {
    set({ expandedTables: new Set<string>() });
  },

  // Refresh schema (reload from backend)
  refreshSchema: async (workspaceId: string) => {
    // Update current workspace ID and clear state before refreshing
    set({
      isLoading: true,
      error: null,
      offlineNotice: null,
      schema: null,
      selectedTableName: null,
      selectedTableDetails: null,
      selectedCollectionName: null,
      selectedCollectionDetails: null,
      _currentWorkspaceId: workspaceId,
    });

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

      // Set default schema filter (defaults to 'public' if it exists)
      const defaultSchema = getDefaultSchemaFilter(refreshedSchema);

      set({
        schema: refreshedSchema,
        isLoading: false,
        isOffline: false,
        lastSchemaSource: "backend",
        cachedAt: Date.now(),
        offlineNotice: null,
        staleFlag: false,
        filter: {
          query: "",
          entityTypes: ["table", "view", "index"],
          onlyWithRelationships: false,
          selectedSchema: defaultSchema,
        },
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

  // Clear all state when switching workspaces
  clearState: () => {
    set({
      schema: null,
      selectedTableName: null,
      selectedTableDetails: null,
      selectedCollectionName: null,
      selectedCollectionDetails: null,
      _currentWorkspaceId: null,
      searchQuery: "",
      isLoading: false,
      error: null,
      isOffline: false,
      lastSchemaSource: null,
      cachedAt: null,
      offlineNotice: null,
      staleFlag: false,
      expandedTables: new Set<string>(),
    });
  },
}));
