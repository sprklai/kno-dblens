import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import { KeychainStorage } from "@/lib/keychain-storage";
import { getVercelProvider } from "@/stores/llm";
import { useWorkspaceStore } from "@/stores/workspace-store";

// Verbosity levels for AI explanations
type ExplanationVerbosity = "concise" | "balanced" | "detailed";

interface TableExplanation {
  table_name: string;
  explanation: string;
  evidence: string[];
  confidence: number;
  fingerprint: string;
  created_at: string;
}

interface ColumnExplanation {
  table_name: string;
  column_name: string;
  explanation: string;
  evidence: string[];
  confidence: number;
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
  columnExplanations: Map<string, ColumnExplanation>;
  relationshipExplanations: Map<string, RelationshipExplanation>;
  queryExplanations: Map<string, QueryExplanation>;

  // Current explanation being viewed
  currentExplanation:
    | TableExplanation
    | ColumnExplanation
    | RelationshipExplanation
    | QueryExplanation
    | null;
  currentExplanationType: "table" | "column" | "relationship" | "query" | null;

  // Annotations
  annotations: Map<string, Annotation[]>;

  // UI state
  isLoading: boolean;
  error: string | null;

  // Actions
  explainTable: (workspaceId: string, tableName: string) => Promise<void>;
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
  clearError: () => void;
}

// Helper function to get current verbosity setting from app settings
async function getVerbosity(): Promise<ExplanationVerbosity> {
  try {
    const settings = await invoke<any>("get_app_settings");
    return settings.explanationVerbosity ?? "balanced";
  } catch {
    return "balanced";
  }
}

export const useExplanationStore = create<ExplanationState>((set, get) => ({
  // Initial state
  tableExplanations: new Map(),
  columnExplanations: new Map(),
  relationshipExplanations: new Map(),
  queryExplanations: new Map(),
  currentExplanation: null,
  currentExplanationType: null,
  annotations: new Map(),
  isLoading: false,
  error: null,

  // Explain a table
  explainTable: async (workspaceId: string, tableName: string) => {
    set({ isLoading: true, error: null });

    // Check cache first
    const cached = get().tableExplanations.get(tableName);
    if (cached) {
      set({
        currentExplanation: cached,
        currentExplanationType: "table",
        isLoading: false,
      });
      return;
    }

    try {
      // Get API key from Keychain
      const apiKey = await KeychainStorage.getApiKey(getVercelProvider());
      const getWorkspaceModel = useWorkspaceStore.getState().getWorkspaceModel;
      const model = getWorkspaceModel(workspaceId);
      const verbosity = await getVerbosity();

      const explanation = await invoke<TableExplanation>(
        "explain_table_command",
        {
          workspaceId,
          tableName,
          providerId: getVercelProvider(),
          modelId: model,
          apiKey,
          verbosity,
        }
      );

      set((state) => {
        const newCache = new Map(state.tableExplanations);
        newCache.set(tableName, explanation);
        return {
          tableExplanations: newCache,
          currentExplanation: explanation,
          currentExplanationType: "table",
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
      const apiKey = await KeychainStorage.getApiKey(getVercelProvider());
      const getWorkspaceModel = useWorkspaceStore.getState().getWorkspaceModel;
      const model = getWorkspaceModel(workspaceId);
      const verbosity = await getVerbosity();

      const explanation = await invoke<ColumnExplanation>(
        "explain_column_command",
        {
          workspaceId,
          tableName,
          columnName,
          providerId: getVercelProvider(),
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
      const apiKey = await KeychainStorage.getApiKey(getVercelProvider());
      const getWorkspaceModel = useWorkspaceStore.getState().getWorkspaceModel;
      const model = getWorkspaceModel(workspaceId);
      const verbosity = await getVerbosity();

      const explanation = await invoke<RelationshipExplanation>(
        "explain_relationship_command",
        {
          workspaceId,
          fromTable: parts[0],
          toTable: parts[1],
          fromColumn: parts[2],
          toColumn: parts[3],
          providerId: getVercelProvider(),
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
      const apiKey = await KeychainStorage.getApiKey(getVercelProvider());
      const getWorkspaceModel = useWorkspaceStore.getState().getWorkspaceModel;
      const model = getWorkspaceModel(workspaceId);
      const verbosity = await getVerbosity();

      const explanation = await invoke<QueryExplanation>(
        "explain_query_command",
        {
          workspaceId,
          query,
          providerId: getVercelProvider(),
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

      set({
        tableExplanations: new Map(),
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

  // Clear error
  clearError: () => set({ error: null }),
}));
