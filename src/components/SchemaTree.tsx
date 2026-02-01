import { useMemo } from "react";

import { SchemaSearch } from "@/components/SchemaSearch";
import { SchemaTreeNode } from "@/components/SchemaTreeNode";
import { Button } from "@/components/ui/button";
import {
  useContainerTerm,
  useNoContainersMessage,
} from "@/hooks/use-terminology";
import {
  AlertCircle,
  ChevronDown,
  Clock,
  Loader2,
  RefreshCw,
  XCircle,
} from "@/lib/icons";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

// Format cache timestamp for display
function formatCacheTimestamp(timestamp: number | null): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const now = new Date();

  // Check if the date is invalid or from epoch (1970)
  // Unix epoch is January 1, 1970 00:00:00 UTC
  const epochTime = new Date(0).getTime();
  // Reject timestamps from 1970 or before January 1, 2020 (reasonable minimum)
  const minimumValidTime = new Date("2020-01-01").getTime();

  if (date.getTime() <= epochTime || date.getTime() < minimumValidTime) {
    return "";
  }

  // Also reject future timestamps
  if (date.getTime() > now.getTime()) {
    return "";
  }

  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString();
}

export function SchemaTree() {
  const { activeWorkspaceId, connectionStatus } = useWorkspaceStore();
  const containerTermPlural = useContainerTerm(true);
  const noContainersMessage = useNoContainersMessage();
  const {
    schema,
    selectedTableName,
    selectedCollectionName,
    expandedTables,
    searchQuery,
    filter,
    isLoading,
    error,
    lastSchemaSource,
    cachedAt,
    staleFlag,
    selectTable,
    selectCollection,
    toggleTableExpanded,
    refreshSchema,
    expandAll,
    collapseAll,
    cancelLoading,
    clearError,
    setFilter,
  } = useSchemaStore();

  // Get unique schemas from the loaded tables
  const availableSchemas = useMemo(() => {
    if (!schema) return [];
    const schemas = new Set<string>();
    for (const table of schema.tables) {
      if (table.schema) {
        schemas.add(table.schema);
      }
    }
    // Sort with 'public' first, then alphabetically
    return Array.from(schemas).sort((a, b) => {
      if (a === "public") return -1;
      if (b === "public") return 1;
      return a.localeCompare(b);
    });
  }, [schema]);

  // Filter and search tables
  const filteredTables = useMemo(() => {
    if (!schema) return [];

    let tables = schema.tables;

    // Filter by database schema (e.g., 'public')
    if (filter.selectedSchema) {
      tables = tables.filter((table) => table.schema === filter.selectedSchema);
    }

    // Filter by entity type
    if (filter.entityTypes.length > 0) {
      tables = tables.filter((table) => {
        if (table.table_type === "Table") {
          return filter.entityTypes.includes("table");
        }
        if (table.table_type === "View") {
          return filter.entityTypes.includes("view");
        }
        return false;
      });
    }

    // Filter by search query
    if (filter.query) {
      const query = filter.query.toLowerCase();
      tables = tables.filter((table) => {
        // Search in table name
        if (table.name.toLowerCase().includes(query)) {
          return true;
        }

        // Search in column names
        const tableColumns = schema.columns.filter(
          (col) => col.table_name === table.name
        );
        return tableColumns.some((col) =>
          col.name.toLowerCase().includes(query)
        );
      });
    }

    // Filter by relationships
    if (filter.onlyWithRelationships) {
      tables = tables.filter((table) => {
        return schema.relationships.some(
          (rel) => rel.from_table === table.name || rel.to_table === table.name
        );
      });
    }

    return tables;
  }, [schema, filter]);

  // Handle click on table (relational) or collection (document)
  const handleTableClick = (name: string) => {
    if (!activeWorkspaceId) return;

    // For document databases, use selectCollection
    if (schema?.paradigm === "document") {
      selectCollection(name, activeWorkspaceId);
    } else {
      // For relational databases, use selectTable
      selectTable(name, activeWorkspaceId);
    }
  };

  const handleTableToggle = (tableName: string) => {
    toggleTableExpanded(tableName);
  };

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertCircle className="h-8 w-8 text-destructive" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-destructive">
            Database Analysis Failed
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{error}</p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              activeWorkspaceId && refreshSchema(activeWorkspaceId)
            }
          >
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            Retry
          </Button>
          <Button size="sm" variant="ghost" onClick={() => clearError()}>
            Dismiss
          </Button>
        </div>
      </div>
    );
  }

  if (isLoading && !schema) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <Loader2
          className="h-8 w-8 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-medium">
            Analyzing your database structure
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            This may take a moment for larger databases...
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            cancelLoading();
          }}
        >
          <XCircle className="mr-2 h-4 w-4" aria-hidden="true" />
          Cancel
        </Button>
      </div>
    );
  }

  if (!schema) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-center">
        <p className="text-sm text-muted-foreground">
          No schema loaded. Connect to a database to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-border p-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Schema</h2>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={expandAll}>
              Expand All
            </Button>
            <Button size="sm" variant="ghost" onClick={collapseAll}>
              Collapse All
            </Button>
            <Button
              disabled={!activeWorkspaceId}
              size="sm"
              variant="ghost"
              onClick={() => {
                if (isLoading) {
                  cancelLoading();
                } else if (activeWorkspaceId) {
                  refreshSchema(activeWorkspaceId);
                }
              }}
            >
              {isLoading ? (
                <>
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Cancel</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Refresh</span>
                </>
              )}
            </Button>
          </div>
        </div>
        {/* Cache Status Indicator */}
        {lastSchemaSource === "cache" && (
          <div className="mt-2 flex items-center gap-2 text-xs">
            <Clock className="h-3 w-3 text-blue-600 dark:text-blue-400" />
            <span className="text-blue-700 dark:text-blue-300">
              Cached {cachedAt ? formatCacheTimestamp(cachedAt) : ""}
            </span>
            {staleFlag && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                Stale
              </span>
            )}
            {connectionStatus === "disconnected" && (
              <span className="text-amber-700 dark:text-amber-400">
                • Offline
              </span>
            )}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="border-b border-border px-2 py-2 space-y-2">
        {/* Schema Selector */}
        {availableSchemas.length > 0 && (
          <div className="relative">
            <select
              className="w-full appearance-none rounded-md border border-input bg-background px-3 py-2 pr-8 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              value={filter.selectedSchema || ""}
              onChange={(e) =>
                setFilter({
                  selectedSchema: e.target.value || null,
                })
              }
            >
              <option value="">All schemas</option>
              {availableSchemas.map((schemaName) => (
                <option key={schemaName} value={schemaName}>
                  {schemaName}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        )}

        {/* Entity Type Filter (Tables/Views) */}
        <div className="relative">
          <select
            className="w-full appearance-none rounded-md border border-input bg-background px-3 py-2 pr-8 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            value={
              filter.entityTypes.length === 0
                ? "all"
                : filter.entityTypes.length === 1
                  ? filter.entityTypes[0]
                  : "all"
            }
            onChange={(e) => {
              const value = e.target.value as "table" | "view" | "all";
              if (value === "all") {
                setFilter({ entityTypes: [] });
              } else {
                setFilter({ entityTypes: [value] });
              }
            }}
          >
            <option value="all">All types</option>
            <option value="table">Tables only</option>
            <option value="view">Views only</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        </div>
      </div>

      {/* Search */}
      <SchemaSearch />

      {/* Tree */}
      <div className="flex-1 overflow-y-auto p-2">
        {/* Document Database (Collections) View */}
        {schema.paradigm === "document" && schema.collections ? (
          schema.collections.length === 0 ? (
            <div className="flex h-full items-center justify-center p-4 text-center">
              <p className="text-sm text-muted-foreground">
                {searchQuery
                  ? `No ${containerTermPlural.toLowerCase()} match your search`
                  : noContainersMessage}
              </p>
            </div>
          ) : (
            <div
              className="space-y-1"
              role="tree"
              aria-label="Database schema tree"
            >
              {schema.collections.map((collection) => {
                const isExpanded = expandedTables.has(collection.name);
                const isSelected = selectedCollectionName === collection.name;
                const collectionFields = (schema.fields || []).filter(
                  (field) => field.collectionName === collection.name
                );

                return (
                  <SchemaTreeNode
                    key={collection.name}
                    data={collection}
                    isExpanded={isExpanded}
                    isSelected={isSelected}
                    type="collection"
                    onClick={() => handleTableClick(collection.name)}
                    onToggle={() => handleTableToggle(collection.name)}
                  >
                    {collectionFields.map((field) => (
                      <SchemaTreeNode
                        key={`${collection.name}.${field.name}`}
                        data={field}
                        type="field"
                      />
                    ))}
                  </SchemaTreeNode>
                );
              })}
            </div>
          )
        ) : filteredTables.length === 0 ? (
          /* Relational Database (Tables) View - Empty State */
          <div className="flex h-full items-center justify-center p-4 text-center">
            <p className="text-sm text-muted-foreground">
              {searchQuery
                ? `No ${containerTermPlural.toLowerCase()} match your search`
                : noContainersMessage}
            </p>
          </div>
        ) : (
          /* Relational Database (Tables) View */
          <div
            className="space-y-1"
            role="tree"
            aria-label="Database schema tree"
          >
            {filteredTables.map((table) => {
              const isExpanded = expandedTables.has(table.name);
              const isSelected = selectedTableName === table.name;
              const tableColumns = schema.columns.filter(
                (col) => col.table_name === table.name
              );

              return (
                <SchemaTreeNode
                  key={table.name}
                  data={table}
                  isExpanded={isExpanded}
                  isSelected={isSelected}
                  type="table"
                  onClick={() => handleTableClick(table.name)}
                  onToggle={() => handleTableToggle(table.name)}
                >
                  {tableColumns.map((column) => (
                    <SchemaTreeNode
                      key={`${table.name}.${column.name}`}
                      data={column}
                      type="column"
                    />
                  ))}
                </SchemaTreeNode>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border p-2">
        <p className="text-xs text-muted-foreground">
          {schema.paradigm === "document" && schema.collections
            ? `${schema.collections.length} ${containerTermPlural.toLowerCase()}`
            : `${filteredTables.length} of ${schema.tables.length} ${containerTermPlural.toLowerCase()}`}
        </p>
      </div>
    </div>
  );
}
