import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import type {
    SchemaFilter,
    SchemaSnapshot,
    TableDetails,
} from "@/types/schema";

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

    // Actions
    loadSchema: (workspaceId: string) => Promise<void>;
    selectTable: (tableName: string) => Promise<void>;
    clearSelection: () => void;
    setSearchQuery: (query: string) => void;
    setFilter: (filter: Partial<SchemaFilter>) => void;
    toggleTableExpanded: (tableName: string) => void;
    expandAll: () => void;
    collapseAll: () => void;
    refreshSchema: (workspaceId: string) => Promise<void>;
    clearError: () => void;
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

    // Load schema metadata for a workspace
    loadSchema: async (workspaceId: string) => {
        set({ isLoading: true, error: null });
        try {
            const schema = await invoke<SchemaSnapshot>(
                "get_schema_metadata_command",
                {
                    workspaceId,
                }
            );

            set({
                schema,
                isLoading: false,
                selectedTableName: null,
                selectedTableDetails: null,
            });
        } catch (error) {
            set({
                error: error instanceof Error ? error.message : String(error),
                isLoading: false,
            });
            throw error;
        }
    },

    // Select a table and load its details
    selectTable: async (tableName: string) => {
        const { schema } = get();
        if (!schema) return;

        set({ isLoading: true, error: null });
        try {
            const tableDetails = await invoke<TableDetails>(
                "get_table_details_command",
                {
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
        set({ isLoading: true, error: null });
        try {
            const refreshedSchema = await invoke<SchemaSnapshot>(
                "get_schema_metadata_command",
                {
                    workspaceId,
                }
            );

            set({
                schema: refreshedSchema,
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
