import dagre from "dagre";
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
import type { RelationshipMetadata } from "@/types/schema";

import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

import { ERDControls } from "./ERDControls";
import { ERDTableNode } from "./ERDTableNode";

// Register custom node types (memoized to avoid React Flow warnings)
const nodeTypes = {
  erdTable: ERDTableNode,
};

// Dagre layout configuration
const dagreGraph = new dagre.graphlib.Graph();
dagreGraph.setDefaultEdgeLabel(() => ({}));

// Get node dimensions based on content
const getNodeDimensions = (
  columnCount: number
): { width: number; height: number } => {
  const minWidth = 200;
  const headerHeight = 50;
  const columnRowHeight = 20;

  const width = minWidth;
  const height = headerHeight + columnCount * columnRowHeight;

  return { width, height };
};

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

// Calculate optimal spacing based on graph density
const calculateOptimalSpacing = (
  nodes: Node[],
  edges: Edge[],
  schema: any
): { nodesep: number; ranksep: number; edgesep: number } => {
  const nodeCount = nodes.length;
  const edgeCount = edges.length;

  // Calculate average columns per table for height estimation
  let totalColumns = 0;
  for (const node of nodes) {
    const cols =
      schema.columns?.filter((c: any) => c.table_name === node.id) || [];
    totalColumns += cols.length;
  }
  const avgColumns = nodeCount > 0 ? totalColumns / nodeCount : 5;

  // Graph density: ratio of edges to possible edges
  const maxEdges = (nodeCount * (nodeCount - 1)) / 2;
  const density = maxEdges > 0 ? edgeCount / maxEdges : 0;

  // Base spacing - smaller for denser graphs
  let nodesep: number;
  let ranksep: number;
  let edgesep: number;

  if (nodeCount <= 5) {
    // Very small graph - generous spacing
    nodesep = 60;
    ranksep = 80;
    edgesep = 30;
  } else if (nodeCount <= 15) {
    // Medium graph - moderate spacing
    nodesep = 50;
    ranksep = 70;
    edgesep = 25;
  } else if (nodeCount <= 30) {
    // Large graph - compact spacing
    nodesep = 40;
    ranksep = 60;
    edgesep = 20;
  } else {
    // Very large graph - minimal spacing
    nodesep = 30;
    ranksep = 50;
    edgesep = 15;
  }

  // Adjust for density - denser graphs need slightly more space for edges
  if (density > 0.3) {
    edgesep = Math.min(edgesep * 1.5, 40);
  }

  // Adjust for average columns - more columns mean taller nodes
  if (avgColumns > 10) {
    nodesep = Math.max(nodesep * 0.8, 25);
  }

  return { nodesep, ranksep, edgesep };
};

// Apply dagre layout to nodes and edges
const applyDagreLayout = (
  nodes: Node[],
  edges: Edge[],
  schema: any
): { nodes: Node[]; edges: Edge[] } => {
  // Guard against missing schema - columns can be empty
  if (!schema) {
    return { nodes, edges };
  }
  const schemaColumns = schema.columns || [];

  // When no edges exist, use grid layout for better visualization
  if (edges.length === 0 && nodes.length > 0) {
    return applyGridLayout(nodes, schema);
  }

  // Calculate optimal spacing based on graph characteristics
  const { nodesep, ranksep, edgesep } = calculateOptimalSpacing(
    nodes,
    edges,
    schema
  );

  // Configure dagre for better ERD layout
  // Use TB (Top to Bottom) for more compact layout when many tables
  const useTopBottom = nodes.length > 15;
  dagreGraph.setGraph({
    rankdir: useTopBottom ? "TB" : "LR",
    nodesep,
    ranksep,
    edgesep,
    marginx: 40,
    marginy: 40,
  });

  // Add nodes to dagre graph
  for (const node of nodes) {
    const nodeColumns = schemaColumns.filter((c: any) => c.table_name === node.id);
    const dimensions = getNodeDimensions(nodeColumns.length);

    dagreGraph.setNode(node.id, {
      width: dimensions.width,
      height: dimensions.height,
    });
  }

  // Add edges to dagre graph
  for (const edge of edges) {
    dagreGraph.setEdge(edge.source, edge.target);
  }

  // Calculate layout
  dagre.layout(dagreGraph);

  // Apply calculated positions to nodes
  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWithPosition.width / 2,
        y: nodeWithPosition.y - nodeWithPosition.height / 2,
      },
      draggable: true,
    };
  });

  return { nodes: layoutedNodes, edges };
};

// Grid layout for when no relationships exist (fallback)
const applyGridLayout = (
  nodes: Node[],
  schema: any
): { nodes: Node[]; edges: Edge[] } => {
  // Calculate optimal grid columns based on node count
  const nodeCount = nodes.length;
  const cols = Math.ceil(Math.sqrt(nodeCount));

  // Calculate actual node dimensions for proper spacing
  const nodeDimensions = nodes.map((node) => {
    const columns =
      schema.columns?.filter((c: any) => c.table_name === node.id) || [];
    return getNodeDimensions(columns.length);
  });

  // Find max dimensions in each column for alignment
  const maxWidthPerCol: number[] = [];
  const maxHeightPerRow: number[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const dims = nodeDimensions[i];

    maxWidthPerCol[col] = Math.max(maxWidthPerCol[col] || 0, dims.width);
    maxHeightPerRow[row] = Math.max(maxHeightPerRow[row] || 0, dims.height);
  }

  // Dynamic gap based on node count
  const gapX = nodeCount > 20 ? 30 : nodeCount > 10 ? 40 : 50;
  const gapY = nodeCount > 20 ? 25 : nodeCount > 10 ? 35 : 45;

  const layoutedNodes = nodes.map((node, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);

    // Calculate position based on preceding column/row widths
    let x = 30; // Initial margin
    for (let c = 0; c < col; c++) {
      x += (maxWidthPerCol[c] || 200) + gapX;
    }

    let y = 30; // Initial margin
    for (let r = 0; r < row; r++) {
      y += (maxHeightPerRow[r] || 100) + gapY;
    }

    return {
      ...node,
      position: { x, y },
      draggable: true,
    };
  });

  return { nodes: layoutedNodes, edges: [] };
};

export function ERDPanel() {
  const {
    schema,
    selectedTableName,
    selectTable,
    lastSchemaSource,
    cachedAt,
    staleFlag,
    filter,
  } = useSchemaStore();
  const { activeWorkspaceId, connectionStatus } = useWorkspaceStore();
  const { fitView } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  // Filter state
  const [filterQuery, setFilterQuery] = useState("");
  const [showTablesOnly, setShowTablesOnly] = useState(false);
  const [showOnlyWithRelationships, setShowOnlyWithRelationships] =
    useState(false);
  const [highlightedTable, setHighlightedTable] = useState<string | null>(null);

  // Track if initial fit view has been done
  const hasInitialFitRef = useRef(false);
  // Track the layout key to detect actual layout changes (not just selection/highlight)
  const layoutKeyRef = useRef("");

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
        const additionalTables = schema.tables.filter((t: any) =>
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

  // Convert schema to nodes and edges - includes selection/highlight state
  // but these don't affect layout
  const { filteredNodes, filteredEdges } = useMemo(() => {
    if (filteredTables.length === 0) {
      return { filteredNodes: [], filteredEdges: [] };
    }

    // Create nodes
    const newNodes: Node[] = filteredTables.map((table) => {
      const tableColumns =
        schema?.columns?.filter((c: any) => c.table_name === table.name) || [];
      const dimensions = getNodeDimensions(tableColumns.length);

      return {
        id: table.name,
        type: "erdTable",
        position: { x: 0, y: 0 },
        data: {
          table,
          columns: tableColumns,
          isSelected: selectedTableName === table.name,
          isHighlighted: highlightedTable === table.name,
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
        const getEdgeColor = (relationship: RelationshipMetadata) => {
          if (relationship.is_explicit) {
            return "hsl(var(--primary))";
          }
          return "hsl(var(--muted-foreground))";
        };

        const getEdgeStyle = (relationship: RelationshipMetadata) => {
          if (relationship.is_explicit) {
            return { strokeWidth: 2 };
          }
          return { strokeWidth: 1, strokeDasharray: "5,5" };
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
        let label = `${typeLabel} | ${columnLabel}`;

        if (!rel.is_explicit && rel.confidence) {
          label += ` (${Math.round(rel.confidence * 100)}%)`;
        }

        // Use high contrast colors for labels
        const labelColor = rel.is_explicit ? "#2563eb" : "#dc2626";
        const bgColor = "#ffffff";

        return {
          id: rel.id,
          source: rel.from_table,
          target: rel.to_table,
          label,
          labelStyle: {
            fontSize: 14,
            fontWeight: 700,
            fill: labelColor,
          },
          labelBgStyle: {
            fill: bgColor,
            fillOpacity: 1,
            stroke: labelColor,
            strokeWidth: 2,
          },
          style: getEdgeStyle(rel),
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: getEdgeColor(rel),
          },
          animated: !rel.is_explicit,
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
  ]);

  // Apply dagre layout when graph structure changes
  useEffect(() => {
    if (filteredNodes.length === 0) {
      setNodes([]);
      setEdges([]);
      layoutKeyRef.current = "";
      return;
    }

    // Check if layout actually needs to change (structure changed, not just selection)
    const needsNewLayout = layoutKey !== layoutKeyRef.current;
    const isInitialLoad = !hasInitialFitRef.current;

    if (needsNewLayout) {
      // Structure changed - apply new layout
      const { nodes: layoutedNodes, edges: layoutedEdges } = applyDagreLayout(
        filteredNodes,
        filteredEdges,
        schema
      );
      layoutKeyRef.current = layoutKey;
      setNodes(layoutedNodes);
      setEdges(layoutedEdges);

      // Fit view to center: on initial load OR when filters change structure
      hasInitialFitRef.current = true;
      setTimeout(() => {
        fitView({
          padding: 0.1,
          duration: isInitialLoad ? 0 : 250, // Instant on initial, animated on filter
          includeHiddenNodes: false,
        });
      }, isInitialLoad ? 100 : 50);
    } else {
      // Only selection/highlight changed - update node data without changing positions
      // This preserves user's current zoom and pan
      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          const matchingNew = filteredNodes.find((n) => n.id === node.id);
          if (matchingNew) {
            return {
              ...node,
              data: matchingNew.data,
            };
          }
          return node;
        })
      );
      setEdges(filteredEdges);
    }
  }, [
    filteredNodes,
    filteredEdges,
    schema,
    setNodes,
    setEdges,
    fitView,
    layoutKey,
  ]);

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

  // Handle fit view - centers and fits all nodes in viewport
  const handleFitView = useCallback(() => {
    fitView({
      padding: 0.1,
      duration: 250,
      includeHiddenNodes: false,
    });
  }, [fitView]);

  // Handle reset layout - re-applies dagre layout and centers
  const handleResetLayout = useCallback(() => {
    if (filteredNodes.length > 0) {
      const { nodes: layoutedNodes, edges: layoutedEdges } = applyDagreLayout(
        filteredNodes,
        filteredEdges,
        schema
      );
      setNodes(layoutedNodes);
      setEdges(layoutedEdges);
      // Force layout key update to prevent immediate re-layout
      layoutKeyRef.current = layoutKey;
      setTimeout(() => {
        fitView({
          padding: 0.1,
          duration: 250,
          includeHiddenNodes: false,
        });
      }, 50);
    }
  }, [
    filteredNodes,
    filteredEdges,
    schema,
    setNodes,
    setEdges,
    fitView,
    layoutKey,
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
          No tables found in the schema.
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
          nodeTypes={nodeTypes}
          minZoom={0.05}
          maxZoom={3}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        >
          <Background />
          <Controls />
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
          {/* Legend */}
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
        </ReactFlow>
      </div>
    </div>
  );
}
