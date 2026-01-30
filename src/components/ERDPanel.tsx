import dagre from "dagre";
import { useCallback, useEffect, useMemo, useState } from "react";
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

// Apply dagre layout to nodes and edges
const applyDagreLayout = (
  nodes: Node[],
  edges: Edge[],
  schema: any
): { nodes: Node[]; edges: Edge[] } => {
  // Guard against incomplete schema
  if (!schema || !schema.columns) {
    return { nodes, edges };
  }

  // When no edges exist, use grid layout for better visualization
  if (edges.length === 0 && nodes.length > 0) {
    return applyGridLayout(nodes, schema);
  }

  // Configure dagre for better ERD layout
  // Use TB (Top to Bottom) for more compact layout when many tables
  const useTopBottom = nodes.length > 15;
  dagreGraph.setGraph({
    rankdir: useTopBottom ? "TB" : "LR",
    nodesep: useTopBottom ? 100 : 180,
    ranksep: useTopBottom ? 150 : 250,
    edgesep: 80,
    marginx: 100,
    marginy: 100,
  });

  // Add nodes to dagre graph
  for (const node of nodes) {
    const columns = schema.columns.filter((c: any) => c.table_name === node.id);
    const dimensions = getNodeDimensions(columns.length);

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
  const cols = Math.ceil(Math.sqrt(nodes.length));
  const nodeWidth = 280;
  const nodeHeight = 200;
  const gapX = 100;
  const gapY = 80;

  const layoutedNodes = nodes.map((node, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const columns = schema.columns.filter((c: any) => c.table_name === node.id);
    const actualHeight = getNodeDimensions(columns.length).height;

    return {
      ...node,
      position: {
        x: col * (nodeWidth + gapX) + 50,
        y: row * (Math.max(nodeHeight, actualHeight) + gapY) + 50,
      },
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

  // Convert schema to nodes and edges with filtering
  const { filteredNodes, filteredEdges } = useMemo(() => {
    if (!schema || !schema.tables || !schema.columns || !schema.relationships) {
      return { filteredNodes: [], filteredEdges: [] };
    }

    console.log(
      "ERD: Schema has",
      schema.relationships.length,
      "relationships"
    );

    // Filter tables
    let filteredTables = schema.tables;

    // Filter by database schema (from global filter)
    // Table names may be schema-qualified (e.g., "public.users") or plain
    if (filter.selectedSchema) {
      filteredTables = filteredTables.filter((t) => {
        // Check both the explicit schema field and schema prefix in name
        if (t.schema === filter.selectedSchema) return true;
        // Handle schema-qualified names (e.g., "public.users")
        if (t.name.startsWith(`${filter.selectedSchema}.`)) return true;
        return false;
      });
    }

    if (showTablesOnly) {
      filteredTables = filteredTables.filter((t) => t.table_type === "Table");
    }

    if (filterQuery) {
      const query = filterQuery.toLowerCase();
      filteredTables = filteredTables.filter((t) =>
        t.name.toLowerCase().includes(query)
      );
    }

    if (showOnlyWithRelationships) {
      const tablesWithRelationships = new Set<string>();
      for (const rel of schema.relationships) {
        tablesWithRelationships.add(rel.from_table);
        tablesWithRelationships.add(rel.to_table);
      }
      filteredTables = filteredTables.filter((t) =>
        tablesWithRelationships.has(t.name)
      );
    }

    // Include cross-schema referenced tables when filtering by schema
    // This ensures edges to other schemas (e.g., auth.users) are visible
    if (filter.selectedSchema && schema.relationships.length > 0) {
      const visibleNames = new Set(filteredTables.map((t) => t.name));
      const crossSchemaRefs = new Set<string>();

      // Find tables referenced by relationships from visible tables
      for (const rel of schema.relationships) {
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

      // Add cross-schema tables to visible set
      if (crossSchemaRefs.size > 0) {
        const additionalTables = schema.tables.filter((t: any) =>
          crossSchemaRefs.has(t.name)
        );
        filteredTables = [...filteredTables, ...additionalTables];
      }
    }

    // Create nodes
    const newNodes: Node[] = filteredTables.map((table) => {
      const tableColumns = schema.columns.filter(
        (c: any) => c.table_name === table.name
      );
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
    const visibleTableNames = new Set(filteredTables.map((t) => t.name));
    const newEdges: Edge[] = schema.relationships
      .filter((rel: RelationshipMetadata) => {
        const hasSource = visibleTableNames.has(rel.from_table);
        const hasTarget = visibleTableNames.has(rel.to_table);
        console.log(
          `Edge ${rel.id}: ${rel.from_table} -> ${rel.to_table}`,
          hasSource && hasTarget ? "KEEP" : "FILTER OUT"
        );
        return hasSource && hasTarget;
      })
      .map((rel: RelationshipMetadata) => {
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
        const labelColor = rel.is_explicit ? "#2563eb" : "#dc2626"; // Blue for FK, Red for inferred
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
      });

    console.log(
      "ERD: Created",
      newEdges.length,
      "edges from",
      schema.relationships.length,
      "relationships"
    );
    console.log("ERD: Sample relationship:", schema.relationships[0]);

    return { filteredNodes: newNodes, filteredEdges: newEdges };
  }, [
    schema,
    filterQuery,
    showTablesOnly,
    showOnlyWithRelationships,
    selectedTableName,
    highlightedTable,
    filter.selectedSchema,
  ]);

  // Apply dagre layout whenever filtered nodes/edges change
  useEffect(() => {
    console.log(
      "ERD: useEffect triggered, filteredNodes:",
      filteredNodes.length,
      "filteredEdges:",
      filteredEdges.length
    );

    if (filteredNodes.length > 0) {
      const { nodes: layoutedNodes, edges: layoutedEdges } = applyDagreLayout(
        filteredNodes,
        filteredEdges,
        schema
      );
      console.log(
        "ERD: After layout -",
        layoutedNodes.length,
        "nodes and",
        layoutedEdges.length,
        "edges"
      );
      console.log("ERD: First edge:", layoutedEdges[0]);
      setNodes(layoutedNodes);
      setEdges(layoutedEdges);

      // Fit view after layout
      setTimeout(() => {
        fitView({ padding: 0.2, duration: 300 });
      }, 100);
    } else {
      setNodes([]);
      setEdges([]);
    }
  }, [filteredNodes, filteredEdges, schema, setNodes, setEdges, fitView]);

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

  // Handle fit view
  const handleFitView = useCallback(() => {
    fitView({ padding: 0.2, duration: 300 });
  }, [fitView]);

  // Handle reset layout
  const handleResetLayout = useCallback(() => {
    if (filteredNodes.length > 0) {
      const { nodes: layoutedNodes, edges: layoutedEdges } = applyDagreLayout(
        filteredNodes,
        filteredEdges,
        schema
      );
      setNodes(layoutedNodes);
      setEdges(layoutedEdges);
      setTimeout(() => {
        fitView({ padding: 0.2, duration: 300 });
      }, 100);
    }
  }, [filteredNodes, filteredEdges, schema, setNodes, setEdges, fitView]);

  // Loading and empty states
  if (!schema || !schema.tables || !schema.columns) {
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
          fitView
          minZoom={0.1}
          maxZoom={2}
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
