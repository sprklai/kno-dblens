import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { useMemo } from "react";

import { SchemaSearch } from "@/components/SchemaSearch";
import { SchemaTreeNode } from "@/components/SchemaTreeNode";
import { Button } from "@/components/ui/button";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function SchemaTree() {
    const { activeWorkspaceId } = useWorkspaceStore();
    const {
        schema,
        selectedTableName,
        expandedTables,
        searchQuery,
        filter,
        isLoading,
        error,
        selectTable,
        toggleTableExpanded,
        refreshSchema,
        expandAll,
        collapseAll,
    } = useSchemaStore();

    // Filter and search tables
    const filteredTables = useMemo(() => {
        if (!schema) return [];

        let tables = schema.tables;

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
                    (rel) =>
                        rel.from_table === table.name ||
                        rel.to_table === table.name
                );
            });
        }

        return tables;
    }, [schema, filter]);

    const handleTableClick = (tableName: string) => {
        selectTable(tableName);
    };

    const handleTableToggle = (tableName: string) => {
        toggleTableExpanded(tableName);
    };

    if (error) {
        return (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
                <AlertCircle className="h-8 w-8 text-destructive" />
                <p className="text-sm text-destructive">{error}</p>
                <Button size="sm" variant="outline" onClick={() => activeWorkspaceId && refreshSchema(activeWorkspaceId)}>
                    <RefreshCw className="h-4 w-4" />
                    Retry
                </Button>
            </div>
        );
    }

    if (isLoading && !schema) {
        return (
            <div className="flex h-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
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
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={expandAll}
                        >
                            Expand All
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={collapseAll}
                        >
                            Collapse All
                        </Button>
                        <Button
                            disabled={isLoading || !activeWorkspaceId}
                            size="sm"
                            variant="ghost"
                            onClick={() => activeWorkspaceId && refreshSchema(activeWorkspaceId)}
                        >
                            {isLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <RefreshCw className="h-4 w-4" />
                            )}
                        </Button>
                    </div>
                </div>
            </div>

            {/* Search */}
            <SchemaSearch />

            {/* Tree */}
            <div className="flex-1 overflow-y-auto p-2">
                {filteredTables.length === 0 ? (
                    <div className="flex h-full items-center justify-center p-4 text-center">
                        <p className="text-sm text-muted-foreground">
                            {searchQuery
                                ? "No tables match your search"
                                : "No tables found"}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-1">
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
                    {filteredTables.length} of {schema.tables.length} tables
                </p>
            </div>
        </div>
    );
}
