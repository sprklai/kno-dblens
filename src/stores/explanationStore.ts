import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import { cacheService } from "@/lib/cache-service";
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
import { KeychainStorage } from "@/lib/keychain-storage";
import { getVerbosity } from "@/lib/settings";
import { getVercelProvider, useLLMStore } from "@/stores/llm";

interface Evidence {
  entity_type: string;
  entity_id: string;
  description: string;
}

interface TableExplanation {
  table_name: string;
  explanation: string;
  evidence: Evidence[];
  confidence: number;
  cached: boolean;
  fingerprint: string;
  created_at: string;
}

interface ColumnExplanation {
  table_name: string;
  column_name: string;
  explanation: string;
  evidence: Evidence[];
  confidence: number;
  cached: boolean;
  fingerprint: string;
  created_at: string;
}

interface CollectionExplanation {
  collection_name: string;
  explanation: string;
  evidence: Evidence[];
  confidence: number;
  cached: boolean;
  fingerprint: string;
  created_at: string;
}

interface RelationshipExplanation {
  relationship_id: string;
  explanation: string;
  cardinality: string;
  lifecycle: string;
  business_meaning: string;
  evidence: string[];
  confidence: number;
  fingerprint: string;
  created_at: string;
}

interface QueryExplanation {
  query: string;
  structure: {
    tables: string[];
    joins: string[];
    filters: string[];
    aggregations: string[];
  };
  semantic_explanation: string;
  expected_behavior: string;
  confidence: number;
  fingerprint: string;
  created_at: string;
}

interface Annotation {
  id: string;
  entity_id: string;
  annotation: string;
  created_at: string;
}

interface ExplanationState {
  // Cached explanations
  tableExplanations: Map<string, TableExplanation>;
  collectionExplanations: Map<string, CollectionExplanation>;
  columnExplanations: Map<string, ColumnExplanation>;
  relationshipExplanations: Map<string, RelationshipExplanation>;
  queryExplanations: Map<string, QueryExplanation>;

  // Current explanation being viewed
  currentExplanation:
    | TableExplanation
    | CollectionExplanation
    | ColumnExplanation
    | RelationshipExplanation
    | QueryExplanation
    | null;
  currentExplanationType:
    | "table"
    | "collection"
    | "column"
    | "relationship"
    | "query"
    | null;

  // Annotations
  annotations: Map<string, Annotation[]>;

  // UI state
  isLoading: boolean;
  isOffline: boolean;
  error: string | null;

  // Workspace tracking (internal)
  _currentWorkspaceId: string | null;

  // Actions
  explainTable: (workspaceId: string, tableName: string) => Promise<void>;
  explainCollection: (
    workspaceId: string,
    collectionName: string
  ) => Promise<void>;
  loadCollectionExplanation: (
    workspaceId: string,
    collectionName: string
  ) => Promise<void>;
  explainColumn: (
    workspaceId: string,
    tableName: string,
    columnName: string
  ) => Promise<void>;
  explainRelationship: (
    workspaceId: string,
    relationshipId: string
  ) => Promise<void>;
  explainQuery: (workspaceId: string, query: string) => Promise<void>;

  saveAnnotation: (
    workspaceId: string,
    entityId: string,
    annotation: string
  ) => Promise<void>;
  loadAnnotations: (workspaceId: string, entityId: string) => Promise<void>;

  clearCurrentExplanation: () => void;
  clearCache: (workspaceId: string) => Promise<void>;
  clearState: () => void;
  clearError: () => void;
}

export const useExplanationStore = create<ExplanationState>((set, get) => ({
  // Initial state
  tableExplanations: new Map(),
  collectionExplanations: new Map(),
  columnExplanations: new Map(),
  relationshipExplanations: new Map(),
  queryExplanations: new Map(),
  currentExplanation: null,
  currentExplanationType: null,
  annotations: new Map(),
  isLoading: false,
  isOffline: false,
  error: null,
  _currentWorkspaceId: null,

  // Explain a table
  explainTable: async (workspaceId: string, tableName: string) => {
    set({ isLoading: true, error: null, isOffline: false });

    // Check in-memory cache first
    const cached = get().tableExplanations.get(tableName);
    if (cached) {
      set({
        currentExplanation: cached,
        currentExplanationType: "table",
        isLoading: false,
      });
      return;
    }

    // Check persistent cache
    const { isOnline } = getOnlineStatus();
    const cacheKey = cacheService.generateKey({
      workspaceId,
      cacheType: "explanation",
      entityType: "table",
      entityId: tableName,
    });

    const persistentCached = await cacheService.get<TableExplanation>(cacheKey);
    if (persistentCached) {
      // Load from persistent cache - PASSIVE, no background refresh
      set({
        tableExplanations: new Map(get().tableExplanations).set(
          tableName,
          persistentCached.data
        ),
        currentExplanation: persistentCached.data,
        currentExplanationType: "table",
        isLoading: false,
        isOffline: !isOnline,
      });

      // If offline, set offline flag
      if (!isOnline) {
        set({ isOffline: true });
      }

      // PASSIVE: Return cached data without auto-refreshing
      // User can call explainTable() again to force regeneration
      return;
    }

    try {
      // Get API key from Keychain
      const providerId = getVercelProvider();
      const apiKey = await KeychainStorage.getApiKey(providerId);
      const config = useLLMStore.getState().config;
      const model = config?.modelId || "openai/gpt-4o";
      const verbosity = await getVerbosity();

      const explanation = await invoke<TableExplanation>(
        "explain_table_command",
        {
          workspaceId,
          tableName,
          providerId,
          modelId: model,
          apiKey,
          verbosity,
        }
      );

      // Update in-memory cache
      set((state) => {
        const newCache = new Map(state.tableExplanations);
        newCache.set(tableName, explanation);
        return {
          tableExplanations: newCache,
          currentExplanation: explanation,
          currentExplanationType: "table",
          isLoading: false,
          isOffline: false,
        };
      });

      // Persist to cache
      await cacheService.set(cacheKey, explanation, {
        workspaceId,
        databaseType: "sqlite", // Will be detected from workspace
        cacheType: "EXPLANATION",
        fingerprint: explanation.fingerprint,
      });
    } catch (error) {
      // If fetch failed and we have cached data, keep it
      if (persistentCached) {
        set({
          isOffline: true,
          isLoading: false,
          error: error instanceof Error ? error.message : String(error),
        });
      } else {
        set({
          error: error instanceof Error ? error.message : String(error),
          isLoading: false,
          isOffline: false,
        });
        throw error;
      }
    }
  },

  // Explain a collection (document databases like MongoDB)
  explainCollection: async (workspaceId: string, collectionName: string) => {
    set({ isLoading: true, error: null, isOffline: false });

    // Check in-memory cache first
    const cached = get().collectionExplanations.get(collectionName);
    if (cached) {
      set({
        currentExplanation: cached,
        currentExplanationType: "collection",
        isLoading: false,
      });
      return;
    }

    // Check persistent cache
    const { isOnline } = getOnlineStatus();
    const cacheKey = cacheService.generateKey({
      workspaceId,
      cacheType: "explanation",
      entityType: "collection",
      entityId: collectionName,
    });

    const persistentCached =
      await cacheService.get<CollectionExplanation>(cacheKey);
    if (persistentCached) {
      // Load from persistent cache - PASSIVE, no background refresh
      set({
        collectionExplanations: new Map(get().collectionExplanations).set(
          collectionName,
          persistentCached.data
        ),
        currentExplanation: persistentCached.data,
        currentExplanationType: "collection",
        isLoading: false,
        isOffline: !isOnline,
      });

      if (!isOnline) {
        set({ isOffline: true });
      }

      return;
    }

    try {
      // Get API key from Keychain
      const providerId = getVercelProvider();
      const apiKey = await KeychainStorage.getApiKey(providerId);
      const config = useLLMStore.getState().config;
      const model = config?.modelId || "openai/gpt-4o";
      const verbosity = await getVerbosity();

      const explanation = await invoke<CollectionExplanation>(
        "explain_collection_command",
        {
          workspaceId,
          collectionName,
          providerId,
          modelId: model,
          apiKey,
          verbosity,
        }
      );

      // Update in-memory cache
      set((state) => {
        const newCache = new Map(state.collectionExplanations);
        newCache.set(collectionName, explanation);
        return {
          collectionExplanations: newCache,
          currentExplanation: explanation,
          currentExplanationType: "collection",
          isLoading: false,
          isOffline: false,
        };
      });

      // Persist to cache
      await cacheService.set(cacheKey, explanation, {
        workspaceId,
        databaseType: "mongodb",
        cacheType: "EXPLANATION",
        fingerprint: explanation.fingerprint,
      });
    } catch (error) {
      // If fetch failed and we have cached data, keep it
      if (persistentCached) {
        set({
          isOffline: true,
          isLoading: false,
          error: error instanceof Error ? error.message : String(error),
        });
      } else {
        set({
          error: error instanceof Error ? error.message : String(error),
          isLoading: false,
          isOffline: false,
        });
        throw error;
      }
    }
  },

  // Load a cached collection explanation (does NOT generate new ones)
  // This checks in-memory cache, persistent frontend cache, and backend KnowledgeStore
  loadCollectionExplanation: async (
    workspaceId: string,
    collectionName: string
  ) => {
    set({ isLoading: true, error: null, isOffline: false });

    // Check in-memory cache first
    const cached = get().collectionExplanations.get(collectionName);
    if (cached) {
      set({
        currentExplanation: cached,
        currentExplanationType: "collection",
        isLoading: false,
      });
      return;
    }

    // Check persistent frontend cache
    const { isOnline } = getOnlineStatus();
    const cacheKey = cacheService.generateKey({
      workspaceId,
      cacheType: "explanation",
      entityType: "collection",
      entityId: collectionName,
    });

    const persistentCached =
      await cacheService.get<CollectionExplanation>(cacheKey);
    if (persistentCached) {
      set({
        collectionExplanations: new Map(get().collectionExplanations).set(
          collectionName,
          persistentCached.data
        ),
        currentExplanation: persistentCached.data,
        currentExplanationType: "collection",
        isLoading: false,
        isOffline: !isOnline,
      });
      return;
    }

    // Check backend KnowledgeStore cache
    if (isOnline) {
      try {
        const backendCached = await invoke<CollectionExplanation | null>(
          "get_collection_explanation_command",
          {
            workspaceId,
            collectionName,
          }
        );

        if (backendCached) {
          // Cache it locally for future use
          set((state) => {
            const newCache = new Map(state.collectionExplanations);
            newCache.set(collectionName, backendCached);
            return {
              collectionExplanations: newCache,
              currentExplanation: backendCached,
              currentExplanationType: "collection",
              isLoading: false,
              isOffline: false,
            };
          });

          // Also persist to frontend cache
          await cacheService.set(cacheKey, backendCached, {
            workspaceId,
            databaseType: "mongodb",
            cacheType: "EXPLANATION",
            fingerprint: backendCached.fingerprint,
          });
          return;
        }
      } catch (error) {
        console.debug(
          "No cached explanation in backend for collection:",
          collectionName,
          error
        );
      }
    }

    // No cached explanation found anywhere
    set({
      currentExplanation: null,
      currentExplanationType: null,
      isLoading: false,
      isOffline: !isOnline,
    });
  },

  // Explain a column
  explainColumn: async (
    workspaceId: string,
    tableName: string,
    columnName: string
  ) => {
    set({ isLoading: true, error: null });

    const cacheKey = `${tableName}.${columnName}`;
    const cached = get().columnExplanations.get(cacheKey);
    if (cached) {
      set({
        currentExplanation: cached,
        currentExplanationType: "column",
        isLoading: false,
      });
      return;
    }

    try {
      // Get API key from Keychain
      const providerId = getVercelProvider();
      const apiKey = await KeychainStorage.getApiKey(providerId);
      const config = useLLMStore.getState().config;
      const model = config?.modelId || "openai/gpt-4o";
      const verbosity = await getVerbosity();

      const explanation = await invoke<ColumnExplanation>(
        "explain_column_command",
        {
          workspaceId,
          tableName,
          columnName,
          providerId,
          modelId: model,
          apiKey,
          verbosity,
        }
      );

      set((state) => {
        const newCache = new Map(state.columnExplanations);
        newCache.set(cacheKey, explanation);
        return {
          columnExplanations: newCache,
          currentExplanation: explanation,
          currentExplanationType: "column",
          isLoading: false,
        };
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  // Explain a relationship
  explainRelationship: async (workspaceId: string, relationshipId: string) => {
    set({ isLoading: true, error: null });

    const cached = get().relationshipExplanations.get(relationshipId);
    if (cached) {
      set({
        currentExplanation: cached,
        currentExplanationType: "relationship",
        isLoading: false,
      });
      return;
    }

    try {
      // Parse relationshipId (format: "from_table:to_table:from_column:to_column")
      const parts = relationshipId.split(":");
      if (parts.length !== 4) {
        throw new Error("Invalid relationship identifier format");
      }

      // Get API key from Keychain
      const providerId = getVercelProvider();
      const apiKey = await KeychainStorage.getApiKey(providerId);
      const config = useLLMStore.getState().config;
      const model = config?.modelId || "openai/gpt-4o";
      const verbosity = await getVerbosity();

      const explanation = await invoke<RelationshipExplanation>(
        "explain_relationship_command",
        {
          workspaceId,
          fromTable: parts[0],
          toTable: parts[1],
          fromColumn: parts[2],
          toColumn: parts[3],
          providerId,
          modelId: model,
          apiKey,
          verbosity,
        }
      );

      set((state) => {
        const newCache = new Map(state.relationshipExplanations);
        newCache.set(relationshipId, explanation);
        return {
          relationshipExplanations: newCache,
          currentExplanation: explanation,
          currentExplanationType: "relationship",
          isLoading: false,
        };
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  // Explain a query
  explainQuery: async (workspaceId: string, query: string) => {
    set({ isLoading: true, error: null });

    const cacheKey = query.trim().toLowerCase();
    const cached = get().queryExplanations.get(cacheKey);
    if (cached) {
      set({
        currentExplanation: cached,
        currentExplanationType: "query",
        isLoading: false,
      });
      return;
    }

    try {
      // Get API key from Keychain
      const providerId = getVercelProvider();
      const apiKey = await KeychainStorage.getApiKey(providerId);
      const config = useLLMStore.getState().config;
      const model = config?.modelId || "openai/gpt-4o";
      const verbosity = await getVerbosity();

      const explanation = await invoke<QueryExplanation>(
        "explain_query_command",
        {
          workspaceId,
          query,
          providerId,
          modelId: model,
          apiKey,
          verbosity,
        }
      );

      set((state) => {
        const newCache = new Map(state.queryExplanations);
        newCache.set(cacheKey, explanation);
        return {
          queryExplanations: newCache,
          currentExplanation: explanation,
          currentExplanationType: "query",
          isLoading: false,
        };
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  // Save an annotation
  saveAnnotation: async (
    workspaceId: string,
    entityId: string,
    annotation: string
  ) => {
    set({ isLoading: true, error: null });
    try {
      await invoke("save_annotation_command", {
        workspaceId,
        entityId,
        annotation,
      });

      // Reload annotations for this entity
      await get().loadAnnotations(workspaceId, entityId);

      set({ isLoading: false });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        isLoading: false,
      });
      throw error;
    }
  },

  // Load annotations for an entity
  loadAnnotations: async (workspaceId: string, entityId: string) => {
    try {
      const annotations = await invoke<Annotation[]>(
        "get_annotations_command",
        {
          workspaceId,
          entityId,
        }
      );

      set((state) => {
        const newAnnotations = new Map(state.annotations);
        newAnnotations.set(entityId, annotations);
        return { annotations: newAnnotations };
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  },

  // Clear current explanation
  clearCurrentExplanation: () => {
    set({
      currentExplanation: null,
      currentExplanationType: null,
    });
  },

  // Clear all cached explanations
  clearCache: async (workspaceId: string) => {
    set({ isLoading: true, error: null });
    try {
      await invoke("clear_cache_command", {
        workspaceId,
      });

      // Clear persistent cache for explanations
      await cacheService.invalidateByType(workspaceId, "EXPLANATION");

      set({
        tableExplanations: new Map(),
        collectionExplanations: new Map(),
        columnExplanations: new Map(),
        relationshipExplanations: new Map(),
        queryExplanations: new Map(),
        currentExplanation: null,
        currentExplanationType: null,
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

  // Clear all state (used when switching workspaces)
  clearState: () => {
    set({
      tableExplanations: new Map(),
      collectionExplanations: new Map(),
      columnExplanations: new Map(),
      relationshipExplanations: new Map(),
      queryExplanations: new Map(),
      currentExplanation: null,
      currentExplanationType: null,
      annotations: new Map(),
      isLoading: false,
      isOffline: false,
      error: null,
      _currentWorkspaceId: null,
    });
  },

  // Clear error
  clearError: () => set({ error: null }),
}));
