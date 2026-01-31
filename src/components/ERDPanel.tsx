import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  Panel,
  MarkerType,
  Position,
} from "reactflow";
import "reactflow/dist/style.css";
import type { LayoutAlgorithm } from "@/lib/erd/types";
import type { RelationshipMetadata, TableMetadata } from "@/types/schema";

import { useContainerTerm } from "@/hooks/use-terminology";
import { applyLayout, getNodeDimensions } from "@/lib/erd";
import { useERDSettingsStore } from "@/stores/erd-settings-store";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

import { ERDLayoutSettings } from "./erd/ERDLayoutSettings";
import { ERDControls } from "./ERDControls";
import { ERDEdge } from "./ERDEdge";
import { ERDTableNode } from "./ERDTableNode";

// Register custom node types (memoized to avoid React Flow warnings)
const nodeTypes = {
  erdTable: ERDTableNode,
};

// Register custom edge types
const edgeTypes = {
  relationship: ERDEdge,
};

// Format cache timestamp for display
function formatCacheTimestamp(timestamp: number | null): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const now = new Date();

  // Check if the date is invalid or from epoch (1970)
  const epochTime = new Date(0).getTime();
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

/**
 * Get node background color based on color mode and table type.
 */
function getNodeBackgroundColor(
  table: TableMetadata,
  colorMode: string,
  colors: {
    nodeTableColor: string;
    nodeViewColor: string;
    nodeCustomColor: string;
  }
): string | undefined {
  switch (colorMode) {
    case "by-table-type":
      return table.table_type === "Table"
        ? colors.nodeTableColor
        : colors.nodeViewColor;
    case "custom":
      return colors.nodeCustomColor;
    default:
      return undefined;
  }
}

/**
 * Get edge color based on color mode and relationship.
 */
function getEdgeColor(
  relationship: RelationshipMetadata,
  colorMode: string,
  colors: {
    edgeExplicitColor: string;
    edgeInferredColor: string;
    edgeCustomColor: string;
    edgeOneToOneColor: string;
    edgeOneToManyColor: string;
    edgeManyToOneColor: string;
    edgeManyToManyColor: string;
  }
): string {
  switch (colorMode) {
    case "by-explicit":
      return relationship.is_explicit
        ? colors.edgeExplicitColor
        : colors.edgeInferredColor;
    case "by-relationship":
      switch (relationship.relationship_type) {
        case "OneToOne":
          return colors.edgeOneToOneColor;
        case "OneToMany":
          return colors.edgeOneToManyColor;
        case "ManyToOne":
          return colors.edgeManyToOneColor;
        case "ManyToMany":
          return colors.edgeManyToManyColor;
        default:
          return colors.edgeExplicitColor;
      }
    case "custom":
      return colors.edgeCustomColor;
    default:
      // Use actual color values (CSS variables don't work in SVG inline styles)
      return relationship.is_explicit ? "#3b82f6" : "#9ca3af";
  }
}

export function ERDPanel() {
  const {
    schema,
    selectedTableName,
    selectTable,
    clearSelection,
    lastSchemaSource,
    cachedAt,
    staleFlag,
    filter,
  } = useSchemaStore();
  const { activeWorkspaceId, connectionStatus } = useWorkspaceStore();
  const { layout, colors, display, setLayoutAlgorithm } = useERDSettingsStore();
  const { fitView } = useReactFlow();

  // Terminology hooks
  const containerTermPlural = useContainerTerm(true);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  // Filter state
  const [filterQuery, setFilterQuery] = useState("");
  const [showTablesOnly, setShowTablesOnly] = useState(false);
  const [showOnlyWithRelationships, setShowOnlyWithRelationships] =
    useState(false);
  const [highlightedTable, setHighlightedTable] = useState<string | null>(null);
  const [highlightedEdge, setHighlightedEdge] = useState<string | null>(null);

  // Settings dialog state
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Layout loading state (for async layouts like ELK)
  const [isLayoutLoading, setIsLayoutLoading] = useState(false);

  // Track if initial fit view has been done
  const hasInitialFitRef = useRef(false);
  // Track the layout key to detect actual layout changes (not just selection/highlight)
  const layoutKeyRef = useRef("");
  // Track layout config to detect config changes
  const layoutConfigRef = useRef<string>("");

  // Compute filtered tables - this determines WHICH nodes exist (affects layout)
  const { filteredTables, filteredRelationships } = useMemo(() => {
    // Handle missing schema or tables - columns/relationships can be empty
    if (!schema || !schema.tables) {
      return { filteredTables: [], filteredRelationships: [] };
    }

    // Use empty arrays as defaults for optional fields
    const allRelationships = schema.relationships || [];

    // Filter tables
    let tables = schema.tables;

    // Filter by database schema (from global filter)
    if (filter.selectedSchema) {
      tables = tables.filter((t) => {
        if (t.schema === filter.selectedSchema) return true;
        if (t.name.startsWith(`${filter.selectedSchema}.`)) return true;
        return false;
      });
    }

    if (showTablesOnly) {
      tables = tables.filter((t) => t.table_type === "Table");
    }

    if (filterQuery) {
      const query = filterQuery.toLowerCase();
      tables = tables.filter((t) => t.name.toLowerCase().includes(query));
    }

    if (showOnlyWithRelationships) {
      const tablesWithRelationships = new Set<string>();
      for (const rel of allRelationships) {
        tablesWithRelationships.add(rel.from_table);
        tablesWithRelationships.add(rel.to_table);
      }
      tables = tables.filter((t) => tablesWithRelationships.has(t.name));
    }

    // Include cross-schema referenced tables when filtering by schema
    if (filter.selectedSchema && allRelationships.length > 0) {
      const visibleNames = new Set(tables.map((t) => t.name));
      const crossSchemaRefs = new Set<string>();

      for (const rel of allRelationships) {
        if (
          visibleNames.has(rel.from_table) &&
          !visibleNames.has(rel.to_table)
        ) {
          crossSchemaRefs.add(rel.to_table);
        }
        if (
          visibleNames.has(rel.to_table) &&
          !visibleNames.has(rel.from_table)
        ) {
          crossSchemaRefs.add(rel.from_table);
        }
      }

      if (crossSchemaRefs.size > 0) {
        const additionalTables = schema.tables.filter((t) =>
          crossSchemaRefs.has(t.name)
        );
        tables = [...tables, ...additionalTables];
      }
    }

    // Filter relationships to only visible tables
    const visibleTableNames = new Set(tables.map((t) => t.name));
    const relationships = allRelationships.filter(
      (rel: RelationshipMetadata) =>
        visibleTableNames.has(rel.from_table) &&
        visibleTableNames.has(rel.to_table)
    );

    return { filteredTables: tables, filteredRelationships: relationships };
  }, [
    schema,
    filterQuery,
    showTablesOnly,
    showOnlyWithRelationships,
    filter.selectedSchema,
  ]);

  // Generate a layout key based on which tables/relationships are visible
  // This changes only when the actual graph structure changes
  const layoutKey = useMemo(() => {
    const tableNames = filteredTables
      .map((t) => t.name)
      .sort()
      .join(",");
    const relIds = filteredRelationships
      .map((r: RelationshipMetadata) => r.id)
      .sort()
      .join(",");
    return `${tableNames}|${relIds}`;
  }, [filteredTables, filteredRelationships]);

  // Generate a config key to detect layout config changes
  const layoutConfigKey = useMemo(() => {
    return JSON.stringify(layout);
  }, [layout]);

  // Convert schema to nodes and edges - includes selection/highlight state
  // but these don't affect layout
  const { filteredNodes, filteredEdges } = useMemo(() => {
    if (filteredTables.length === 0) {
      return { filteredNodes: [], filteredEdges: [] };
    }

    // Create nodes
    const newNodes: Node[] = filteredTables.map((table) => {
      const tableColumns =
        schema?.columns?.filter((c) => c.table_name === table.name) || [];
      const dimensions = getNodeDimensions(tableColumns.length);

      const backgroundColor = getNodeBackgroundColor(
        table,
        colors.nodeColorMode,
        colors
      );

      return {
        id: table.name,
        type: "erdTable",
        position: { x: 0, y: 0 },
        data: {
          table,
          columns: tableColumns,
          isSelected: selectedTableName === table.name,
          isHighlighted: highlightedTable === table.name,
          backgroundColor,
        },
        style: {
          width: dimensions.width,
        },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      };
    });

    // Create edges from relationships
    const newEdges: Edge[] = filteredRelationships.map(
      (rel: RelationshipMetadata) => {
        const edgeColor = getEdgeColor(rel, colors.edgeColorMode, colors);

        const getEdgeStyle = (relationship: RelationshipMetadata) => {
          if (relationship.is_explicit) {
            return { strokeWidth: 2, stroke: edgeColor };
          }
          return { strokeWidth: 1, strokeDasharray: "5,5", stroke: edgeColor };
        };

        const getTypeLabel = (type: string) => {
          const typeMap: Record<string, string> = {
            OneToOne: "1:1",
            OneToMany: "1:N",
            ManyToOne: "N:1",
            ManyToMany: "N:N",
          };
          return typeMap[type] || "";
        };

        const typeLabel = getTypeLabel(rel.relationship_type);
        const columnLabel = `${rel.from_column} → ${rel.to_column}`;
        let label = display.showEdgeLabels
          ? `${typeLabel} | ${columnLabel}`
          : "";

        if (!rel.is_explicit && rel.confidence && display.showEdgeLabels) {
          label += ` (${Math.round(rel.confidence * 100)}%)`;
        }

        // Use high contrast colors for labels
        const labelColor = rel.is_explicit ? "#2563eb" : "#dc2626";
        const bgColor = "#ffffff";

        return {
          id: rel.id,
          source: rel.from_table,
          target: rel.to_table,
          type: display.edgeType,
          label,
          labelStyle: display.showEdgeLabels
            ? {
                fontSize: 14,
                fontWeight: 700,
                fill: labelColor,
              }
            : undefined,
          labelBgStyle: display.showEdgeLabels
            ? {
                fill: bgColor,
                fillOpacity: 1,
                stroke: labelColor,
                strokeWidth: 2,
              }
            : undefined,
          style: getEdgeStyle(rel),
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: edgeColor,
          },
          animated: display.animateEdges && !rel.is_explicit,
        };
      }
    );

    return { filteredNodes: newNodes, filteredEdges: newEdges };
  }, [
    filteredTables,
    filteredRelationships,
    schema?.columns,
    selectedTableName,
    highlightedTable,
    colors,
    display.showEdgeLabels,
    display.animateEdges,
    display.edgeType,
  ]);

  // Compute focused nodes and edges based on selection/highlight state
  const { focusedNodeIds, focusedEdgeIds } = useMemo(() => {
    // If an edge is highlighted, only show its connected nodes
    if (highlightedEdge) {
      const edge = filteredRelationships.find(
        (rel: RelationshipMetadata) => rel.id === highlightedEdge
      );
      if (edge) {
        return {
          focusedNodeIds: new Set([edge.from_table, edge.to_table]),
          focusedEdgeIds: new Set([highlightedEdge]),
        };
      }
    }

    // If a node is selected, show it and all connected nodes/edges
    if (selectedTableName) {
      const connectedEdges = filteredRelationships.filter(
        (rel: RelationshipMetadata) =>
          rel.from_table === selectedTableName ||
          rel.to_table === selectedTableName
      );
      const connectedNodeIds = new Set<string>([selectedTableName]);
      const connectedEdgeIds = new Set<string>();

      for (const edge of connectedEdges) {
        connectedEdgeIds.add(edge.id);
        connectedNodeIds.add(edge.from_table);
        connectedNodeIds.add(edge.to_table);
      }

      return {
        focusedNodeIds: connectedNodeIds,
        focusedEdgeIds: connectedEdgeIds,
      };
    }

    // No focus - show everything
    return { focusedNodeIds: null, focusedEdgeIds: null };
  }, [highlightedEdge, selectedTableName, filteredRelationships]);

  // Apply focus/dim state to nodes and edges
  const nodesWithFocus = useMemo(() => {
    if (!focusedNodeIds) return filteredNodes;
    return filteredNodes.map((node) => ({
      ...node,
      data: {
        ...node.data,
        isDimmed: !focusedNodeIds.has(node.id),
      },
    }));
  }, [filteredNodes, focusedNodeIds]);

  const edgesWithFocus = useMemo(() => {
    if (!focusedEdgeIds) return filteredEdges;
    return filteredEdges.map((edge) => ({
      ...edge,
      data: {
        ...edge.data,
        isDimmed: !focusedEdgeIds.has(edge.id),
      },
    }));
  }, [filteredEdges, focusedEdgeIds]);

  // Apply layout when graph structure or config changes
  useEffect(() => {
    if (nodesWithFocus.length === 0) {
      setNodes([]);
      setEdges([]);
      layoutKeyRef.current = "";
      layoutConfigRef.current = "";
      return;
    }

    // Check if layout needs to change
    const structureChanged = layoutKey !== layoutKeyRef.current;
    const configChanged = layoutConfigKey !== layoutConfigRef.current;
    const needsNewLayout = structureChanged || configChanged;
    const isInitialLoad = !hasInitialFitRef.current;

    if (needsNewLayout) {
      // Structure or config changed - apply new layout
      setIsLayoutLoading(true);

      applyLayout(
        layout.algorithm,
        nodesWithFocus,
        edgesWithFocus,
        schema,
        layout
      )
        .then(({ nodes: layoutedNodes, edges: layoutedEdges }) => {
          layoutKeyRef.current = layoutKey;
          layoutConfigRef.current = layoutConfigKey;
          setNodes(layoutedNodes);
          setEdges(layoutedEdges);

          // Fit view to center: on initial load OR when filters change structure
          hasInitialFitRef.current = true;
          setTimeout(
            () => {
              fitView({
                padding: 0.1,
                duration: isInitialLoad ? 0 : 250,
                includeHiddenNodes: false,
              });
            },
            isInitialLoad ? 100 : 50
          );
        })
        .catch((error) => {
          console.error("Layout failed:", error);
        })
        .finally(() => {
          setIsLayoutLoading(false);
        });
    } else {
      // Only selection/highlight/colors/focus changed - update node/edge data without changing positions
      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          const matchingNew = nodesWithFocus.find((n) => n.id === node.id);
          if (matchingNew) {
            return {
              ...node,
              data: matchingNew.data,
            };
          }
          return node;
        })
      );
      setEdges(edgesWithFocus);
    }
  }, [
    nodesWithFocus,
    edgesWithFocus,
    schema,
    setNodes,
    setEdges,
    fitView,
    layoutKey,
    layoutConfigKey,
    layout,
  ]);

  // Handle layout algorithm change
  const handleLayoutChange = useCallback(
    (algorithm: LayoutAlgorithm) => {
      setLayoutAlgorithm(algorithm);
    },
    [setLayoutAlgorithm]
  );

  // Handle node click
  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (activeWorkspaceId) {
        selectTable(node.id, activeWorkspaceId);
      }
    },
    [selectTable, activeWorkspaceId]
  );

  // Handle node hover for highlighting
  const onNodeMouseEnter = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      setHighlightedTable(node.id);
    },
    []
  );

  const onNodeMouseLeave = useCallback(() => {
    setHighlightedTable(null);
  }, []);

  // Handle edge hover for highlighting
  const onEdgeMouseEnter = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      setHighlightedEdge(edge.id);
    },
    []
  );

  const onEdgeMouseLeave = useCallback(() => {
    setHighlightedEdge(null);
  }, []);

  // Handle pane click to deselect
  const onPaneClick = useCallback(() => {
    if (selectedTableName) {
      clearSelection();
    }
  }, [selectedTableName, clearSelection]);

  // Handle Escape key to deselect
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (selectedTableName) {
          clearSelection();
        }
        setHighlightedEdge(null);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectedTableName, clearSelection]);

  // Handle fit view - centers and fits all nodes in viewport
  const handleFitView = useCallback(() => {
    fitView({
      padding: 0.1,
      duration: 250,
      includeHiddenNodes: false,
    });
  }, [fitView]);

  // Handle reset layout - re-applies current layout algorithm and centers
  const handleResetLayout = useCallback(() => {
    if (nodesWithFocus.length > 0) {
      setIsLayoutLoading(true);

      applyLayout(
        layout.algorithm,
        nodesWithFocus,
        edgesWithFocus,
        schema,
        layout
      )
        .then(({ nodes: layoutedNodes, edges: layoutedEdges }) => {
          setNodes(layoutedNodes);
          setEdges(layoutedEdges);
          // Force layout key update to prevent immediate re-layout
          layoutKeyRef.current = layoutKey;
          layoutConfigRef.current = layoutConfigKey;
          setTimeout(() => {
            fitView({
              padding: 0.1,
              duration: 250,
              includeHiddenNodes: false,
            });
          }, 50);
        })
        .catch((error) => {
          console.error("Reset layout failed:", error);
        })
        .finally(() => {
          setIsLayoutLoading(false);
        });
    }
  }, [
    nodesWithFocus,
    edgesWithFocus,
    schema,
    layout,
    setNodes,
    setEdges,
    fitView,
    layoutKey,
    layoutConfigKey,
  ]);

  // Loading and empty states
  if (!schema || !schema.tables) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          {connectionStatus === "disconnected"
            ? "Disconnected from database. Reconnect to view the ERD diagram."
            : "No schema loaded. Connect to a database to view the ERD diagram."}
        </p>
      </div>
    );
  }

  if (schema.tables.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          No {containerTermPlural.toLowerCase()} found in the schema.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Cache Status Banner */}
      {lastSchemaSource === "cache" && (
        <div className="flex items-center justify-between border-b border-border bg-blue-50 dark:bg-blue-950/20 px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-blue-500" />
            <span className="text-blue-700 dark:text-blue-300">
              Using cached schema
              {cachedAt ? ` • Updated ${formatCacheTimestamp(cachedAt)}` : ""}
            </span>
            {staleFlag && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                Stale
              </span>
            )}
          </div>
          {connectionStatus === "disconnected" && (
            <span className="text-amber-700 dark:text-amber-400">
              • Offline mode
            </span>
          )}
        </div>
      )}

      {/* Controls */}
      <ERDControls
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
        showTablesOnly={showTablesOnly}
        onShowTablesOnlyChange={setShowTablesOnly}
        showOnlyWithRelationships={showOnlyWithRelationships}
        onShowOnlyWithRelationshipsChange={setShowOnlyWithRelationships}
        onFitView={handleFitView}
        onResetLayout={handleResetLayout}
        currentLayout={layout.algorithm}
        onLayoutChange={handleLayoutChange}
        onOpenSettings={() => setSettingsOpen(true)}
        isLayoutLoading={isLayoutLoading}
      />

      {/* Graph */}
      <div className="flex-1 overflow-hidden">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          onNodeMouseEnter={onNodeMouseEnter}
          onNodeMouseLeave={onNodeMouseLeave}
          onEdgeMouseEnter={onEdgeMouseEnter}
          onEdgeMouseLeave={onEdgeMouseLeave}
          onPaneClick={onPaneClick}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          minZoom={0.05}
          maxZoom={3}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        >
          <Background />
          <Controls />
          {display.showMinimap && (
            <MiniMap
              nodeColor={(node) => {
                if (node.id === selectedTableName) {
                  return "hsl(var(--primary))";
                }
                if (highlightedTable && node.id === highlightedTable) {
                  return "hsl(var(--primary) / 0.5)";
                }
                return "hsl(var(--muted))";
              }}
              nodeStrokeWidth={3}
              zoomable
              pannable
            />
          )}
          {/* Legend */}
          {display.showLegend && (
            <Panel position="top-right" className="bg-background/95">
              <div className="rounded-lg border border-border bg-card p-3 text-xs">
                <div className="mb-2 font-semibold">Legend</div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="h-0.5 w-8 bg-primary" />
                    <span className="text-muted-foreground">Foreign Key</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-0.5 w-8 border-b border-dashed border-muted-foreground" />
                    <span className="text-muted-foreground">Inferred</span>
                  </div>
                  <div className="mt-2 pt-2 border-t border-border">
                    <div className="text-muted-foreground">
                      <span className="font-medium">1:1</span> One-to-One
                    </div>
                    <div className="text-muted-foreground">
                      <span className="font-medium">1:N</span> One-to-Many
                    </div>
                    <div className="text-muted-foreground">
                      <span className="font-medium">N:1</span> Many-to-One
                    </div>
                    <div className="text-muted-foreground">
                      <span className="font-medium">N:N</span> Many-to-Many
                    </div>
                  </div>
                </div>
              </div>
            </Panel>
          )}
        </ReactFlow>
      </div>

      {/* Settings Dialog */}
      <ERDLayoutSettings open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
