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
import type { CollectionType, DocumentRelationshipType } from "@/types/schema";

import { HoverCard, HoverCardContent } from "@/components/ui/hover-card";
import {
  applyLayout,
  createDefaultLayoutConfig,
} from "@/lib/erd/layout-engine";
import { Info } from "@/lib/icons";
import { useERDSettingsStore } from "@/stores/erd-settings-store";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

import { DocumentCollectionNode } from "./DocumentCollectionNode";
import { DocumentERDControls } from "./DocumentERDControls";
import { DocumentERDEdge } from "./DocumentERDEdge";
import { ERDLayoutSettings } from "./ERDLayoutSettings";
import {
  applyDagreLayout,
  formatCacheTimestamp,
  getNodeDimensions,
} from "./layout-utils";

// Register custom node types
const nodeTypes = {
  documentCollection: DocumentCollectionNode,
};

// Register custom edge types
const edgeTypes = {
  documentRelationship: DocumentERDEdge,
};

export function DocumentERDPanel() {
  const {
    schema,
    selectedCollectionName,
    selectCollection,
    clearCollectionSelection,
    lastSchemaSource,
    cachedAt,
    staleFlag,
  } = useSchemaStore();
  const { activeWorkspaceId, connectionStatus } = useWorkspaceStore();
  const { layout, display, setLayoutAlgorithm } = useERDSettingsStore();
  const { fitView } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  // Filter state
  const [filterQuery, setFilterQuery] = useState("");
  const [collectionTypeFilter, setCollectionTypeFilter] = useState<
    CollectionType[]
  >(["Collection", "View", "TimeSeries", "Capped"]);
  const [relationshipTypeFilter, setRelationshipTypeFilter] = useState<
    DocumentRelationshipType[]
  >(["ManualReference", "DbRef", "Embedded", "ArrayReference"]);
  const [showOnlyWithRelationships, setShowOnlyWithRelationships] =
    useState(false);
  const [showEmbeddedRelationships, setShowEmbeddedRelationships] =
    useState(true);
  const [highlightedCollection, setHighlightedCollection] = useState<
    string | null
  >(null);
  const [highlightedEdge, setHighlightedEdge] = useState<string | null>(null);

  // Layout state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isLayoutLoading, setIsLayoutLoading] = useState(false);

  // Layout tracking
  const hasInitialFitRef = useRef(false);
  const layoutKeyRef = useRef("");

  // Get collections and fields from schema
  const collections = useMemo(
    () => schema?.collections ?? [],
    [schema?.collections]
  );
  const fields = useMemo(() => schema?.fields ?? [], [schema?.fields]);
  const documentRelationships = useMemo(
    () => schema?.documentRelationships ?? [],
    [schema?.documentRelationships]
  );

  // Compute filtered collections and relationships
  const { filteredCollections, filteredRelationships } = useMemo(() => {
    if (collections.length === 0) {
      return { filteredCollections: [], filteredRelationships: [] };
    }

    let filtered = collections;

    // Filter by collection type (4 types: Collection, View, TimeSeries, Capped)
    if (collectionTypeFilter.length < 4) {
      filtered = filtered.filter((c) =>
        collectionTypeFilter.includes(c.collectionType)
      );
    }

    // Filter by search query
    if (filterQuery) {
      const query = filterQuery.toLowerCase();
      filtered = filtered.filter((c) => c.name.toLowerCase().includes(query));
    }

    // Filter by relationships
    if (showOnlyWithRelationships) {
      const collectionsWithRelationships = new Set<string>();
      for (const rel of documentRelationships) {
        collectionsWithRelationships.add(rel.fromCollection);
        collectionsWithRelationships.add(rel.toCollection);
      }
      filtered = filtered.filter((c) =>
        collectionsWithRelationships.has(c.name)
      );
    }

    // Filter relationships to visible collections and selected types
    const visibleCollectionNames = new Set(filtered.map((c) => c.name));
    let filteredRels = documentRelationships.filter(
      (rel) =>
        visibleCollectionNames.has(rel.fromCollection) &&
        visibleCollectionNames.has(rel.toCollection) &&
        relationshipTypeFilter.includes(rel.relationshipType)
    );

    // Optionally hide embedded relationships
    if (!showEmbeddedRelationships) {
      filteredRels = filteredRels.filter(
        (rel) => rel.relationshipType !== "Embedded"
      );
    }

    return {
      filteredCollections: filtered,
      filteredRelationships: filteredRels,
    };
  }, [
    collections,
    collectionTypeFilter,
    filterQuery,
    showOnlyWithRelationships,
    documentRelationships,
    relationshipTypeFilter,
    showEmbeddedRelationships,
  ]);

  // Generate layout key for detecting structural changes
  const layoutKey = useMemo(() => {
    const collectionNames = filteredCollections
      .map((c) => c.name)
      .sort()
      .join(",");
    const relIds = filteredRelationships
      .map((r) => `${r.fromCollection}-${r.toCollection}-${r.relationshipType}`)
      .sort()
      .join(",");
    return `${collectionNames}|${relIds}`;
  }, [filteredCollections, filteredRelationships]);

  // Convert schema to nodes and edges
  const { filteredNodes, filteredEdges } = useMemo(() => {
    if (filteredCollections.length === 0) {
      return { filteredNodes: [], filteredEdges: [] };
    }

    // Create nodes for each collection
    const newNodes: Node[] = filteredCollections.map((collection) => {
      const collectionFields = fields.filter(
        (f) => f.collectionName === collection.name
      );
      const dimensions = getNodeDimensions(collectionFields.length);

      return {
        id: collection.name,
        type: "documentCollection",
        position: { x: 0, y: 0 },
        data: {
          collection,
          fields: collectionFields,
          isSelected: selectedCollectionName === collection.name,
          isHighlighted: highlightedCollection === collection.name,
        },
        style: {
          width: dimensions.width,
        },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      };
    });

    // Create edges for relationships
    // Filter out relationships with empty target collections (broken embedded refs)
    const validRelationships = filteredRelationships.filter(
      (rel) => rel.toCollection && rel.toCollection.trim() !== ""
    );

    const newEdges: Edge[] = validRelationships.map((rel, index) => {
      const getEdgeColor = (type: DocumentRelationshipType) => {
        const colors: Record<DocumentRelationshipType, string> = {
          ManualReference: "rgb(59, 130, 246)", // blue-500
          DbRef: "rgb(139, 92, 246)", // violet-500
          Embedded: "rgb(6, 182, 212)", // cyan-500
          ArrayReference: "rgb(236, 72, 153)", // pink-500
        };
        return colors[type] || "rgb(156, 163, 175)";
      };

      const isEmbedded = rel.relationshipType === "Embedded";

      return {
        id: `${rel.fromCollection}-${rel.toCollection}-${rel.fieldPath}-${index}`,
        source: rel.fromCollection,
        target: rel.toCollection,
        type: "documentRelationship",
        data: { relationship: rel },
        style: {
          stroke: getEdgeColor(rel.relationshipType),
          strokeWidth: isEmbedded ? 1.5 : 2,
          strokeDasharray: isEmbedded ? "5,5" : "0",
          opacity: rel.confidence < 0.7 ? 0.7 : 1,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: getEdgeColor(rel.relationshipType),
        },
        label: display.showEdgeLabels
          ? `${rel.relationshipType === "Embedded" ? "Embed" : rel.relationshipType === "ManualReference" ? "Ref" : rel.relationshipType === "DbRef" ? "DBRef" : "Array"} | ${rel.fieldPath}`
          : undefined,
        labelStyle: display.showEdgeLabels
          ? {
              fontSize: 11,
              fontWeight: 600,
              fill: getEdgeColor(rel.relationshipType),
            }
          : undefined,
        labelBgStyle: display.showEdgeLabels
          ? {
              fill: "#ffffff",
              fillOpacity: 0.95,
              stroke: getEdgeColor(rel.relationshipType),
              strokeWidth: 1,
            }
          : undefined,
        animated: display.animateEdges && rel.confidence < 0.8,
      };
    });

    return { filteredNodes: newNodes, filteredEdges: newEdges };
  }, [
    filteredCollections,
    filteredRelationships,
    fields,
    selectedCollectionName,
    highlightedCollection,
    display.edgeType,
    display.showEdgeLabels,
    display.animateEdges,
  ]);

  // Compute focused nodes and edges based on selection/highlight state
  const { focusedNodeIds, focusedEdgeIds } = useMemo(() => {
    // If an edge is highlighted, only show its connected nodes
    if (highlightedEdge) {
      // Find the edge to get source/target
      const hoveredEdge = filteredEdges.find((e) => e.id === highlightedEdge);
      if (hoveredEdge) {
        return {
          focusedNodeIds: new Set([hoveredEdge.source, hoveredEdge.target]),
          focusedEdgeIds: new Set([highlightedEdge]),
        };
      }
    }

    // If a node is selected, show it and all connected nodes/edges
    if (selectedCollectionName) {
      const connectedEdgeIds = new Set<string>();
      const connectedNodeIds = new Set<string>([selectedCollectionName]);

      for (const edge of filteredEdges) {
        if (
          edge.source === selectedCollectionName ||
          edge.target === selectedCollectionName
        ) {
          connectedEdgeIds.add(edge.id);
          connectedNodeIds.add(edge.source);
          connectedNodeIds.add(edge.target);
        }
      }

      return {
        focusedNodeIds: connectedNodeIds,
        focusedEdgeIds: connectedEdgeIds,
      };
    }

    // No focus - show everything
    return { focusedNodeIds: null, focusedEdgeIds: null };
  }, [highlightedEdge, selectedCollectionName, filteredEdges]);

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

  // Helper to get field count for a collection
  const getFieldCount = useCallback(
    (collectionName: string) => {
      return fields.filter((f) => f.collectionName === collectionName).length;
    },
    [fields]
  );

  // Apply layout with the selected algorithm
  const applyLayoutAsync = useCallback(
    async (nodesToLayout: Node[], edgesToLayout: Edge[], animate: boolean) => {
      if (nodesToLayout.length === 0) {
        setNodes([]);
        setEdges([]);
        return;
      }

      setIsLayoutLoading(true);
      try {
        const layoutConfig = createDefaultLayoutConfig(layout.algorithm);
        layoutConfig.direction = layout.direction;
        layoutConfig.spacing = layout.spacing;

        const result = await applyLayout(
          layout.algorithm,
          nodesToLayout,
          edgesToLayout,
          schema,
          layoutConfig
        );

        setNodes(result.nodes);
        setEdges(result.edges);

        setTimeout(
          () => {
            fitView({
              padding: 0.1,
              duration: animate ? 250 : 0,
              includeHiddenNodes: false,
            });
          },
          animate ? 50 : 100
        );
      } catch (error) {
        console.error("Layout failed:", error);
        // Fallback to dagre layout
        const { nodes: layoutedNodes, edges: layoutedEdges } = applyDagreLayout(
          nodesToLayout,
          edgesToLayout,
          getFieldCount
        );
        setNodes(layoutedNodes);
        setEdges(layoutedEdges);
      } finally {
        setIsLayoutLoading(false);
      }
    },
    [layout, schema, setNodes, setEdges, fitView, getFieldCount]
  );

  // Apply layout when structure changes
  useEffect(() => {
    if (nodesWithFocus.length === 0) {
      setNodes([]);
      setEdges([]);
      layoutKeyRef.current = "";
      return;
    }

    const needsNewLayout = layoutKey !== layoutKeyRef.current;
    const isInitialLoad = !hasInitialFitRef.current;

    if (needsNewLayout) {
      layoutKeyRef.current = layoutKey;
      hasInitialFitRef.current = true;
      applyLayoutAsync(nodesWithFocus, edgesWithFocus, !isInitialLoad);
    } else {
      // Only selection/highlight/focus changed - update node data without repositioning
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
    setNodes,
    setEdges,
    layoutKey,
    applyLayoutAsync,
  ]);

  // Handle layout algorithm change
  const handleLayoutChange = useCallback(
    (algorithm: LayoutAlgorithm) => {
      setLayoutAlgorithm(algorithm);
      // Re-apply layout with new algorithm
      if (nodesWithFocus.length > 0) {
        applyLayoutAsync(nodesWithFocus, edgesWithFocus, true);
      }
    },
    [setLayoutAlgorithm, nodesWithFocus, edgesWithFocus, applyLayoutAsync]
  );

  // Re-apply layout when settings change (direction or spacing)
  const prevLayoutRef = useRef(layout);
  useEffect(() => {
    const prevLayout = prevLayoutRef.current;
    const settingsChanged =
      prevLayout.direction !== layout.direction ||
      JSON.stringify(prevLayout.spacing) !== JSON.stringify(layout.spacing);

    if (settingsChanged && nodesWithFocus.length > 0) {
      applyLayoutAsync(nodesWithFocus, edgesWithFocus, true);
    }
    prevLayoutRef.current = layout;
  }, [layout, nodesWithFocus, edgesWithFocus, applyLayoutAsync]);

  // Handle node click
  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      if (activeWorkspaceId) {
        selectCollection(node.id, activeWorkspaceId);
      }
    },
    [selectCollection, activeWorkspaceId]
  );

  // Handle node hover
  const onNodeMouseEnter = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      setHighlightedCollection(node.id);
    },
    []
  );

  const onNodeMouseLeave = useCallback(() => {
    setHighlightedCollection(null);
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

  // Handle pane click - clear selection to show all nodes/edges
  const onPaneClick = useCallback(() => {
    clearCollectionSelection();
    setHighlightedEdge(null);
    setHighlightedCollection(null);
  }, [clearCollectionSelection]);

  // Handle Escape key - clear selection to show all nodes/edges
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        clearCollectionSelection();
        setHighlightedEdge(null);
        setHighlightedCollection(null);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [clearCollectionSelection]);

  // Handle fit view
  const handleFitView = useCallback(() => {
    fitView({
      padding: 0.1,
      duration: 250,
      includeHiddenNodes: false,
    });
  }, [fitView]);

  // Handle reset layout
  const handleResetLayout = useCallback(() => {
    if (nodesWithFocus.length > 0) {
      layoutKeyRef.current = layoutKey;
      applyLayoutAsync(nodesWithFocus, edgesWithFocus, true);
    }
  }, [nodesWithFocus, edgesWithFocus, layoutKey, applyLayoutAsync]);

  // Loading and empty states
  if (!schema || schema.paradigm !== "document") {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          {connectionStatus === "disconnected"
            ? "Disconnected from database. Reconnect to view the ERD diagram."
            : "No document schema loaded. Connect to a MongoDB database to view the collection diagram."}
        </p>
      </div>
    );
  }

  if (collections.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          No collections found in the database.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Cache Status Banner */}
      {lastSchemaSource === "cache" && (
        <div className="flex items-center justify-between border-b border-border bg-emerald-50 dark:bg-emerald-950/20 px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-emerald-700 dark:text-emerald-300">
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
      <DocumentERDControls
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
        collectionTypeFilter={collectionTypeFilter}
        onCollectionTypeFilterChange={setCollectionTypeFilter}
        relationshipTypeFilter={relationshipTypeFilter}
        onRelationshipTypeFilterChange={setRelationshipTypeFilter}
        showOnlyWithRelationships={showOnlyWithRelationships}
        onShowOnlyWithRelationshipsChange={setShowOnlyWithRelationships}
        showEmbeddedRelationships={showEmbeddedRelationships}
        onShowEmbeddedRelationshipsChange={setShowEmbeddedRelationships}
        onFitView={handleFitView}
        onResetLayout={handleResetLayout}
        currentLayout={layout.algorithm}
        onLayoutChange={handleLayoutChange}
        onOpenSettings={() => setSettingsOpen(true)}
        isLayoutLoading={isLayoutLoading}
      />

      {/* Layout Settings Dialog */}
      <ERDLayoutSettings open={settingsOpen} onOpenChange={setSettingsOpen} />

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
                if (node.id === selectedCollectionName) {
                  return "rgb(16, 185, 129)"; // emerald-500
                }
                if (
                  highlightedCollection &&
                  node.id === highlightedCollection
                ) {
                  return "rgb(16, 185, 129, 0.5)";
                }
                return "hsl(var(--muted))";
              }}
              nodeStrokeWidth={3}
              zoomable
              pannable
            />
          )}

          {/* Legend Panel */}
          {display.showLegend && (
            <Panel position="top-right" className="bg-background/95">
              <div className="rounded-lg border border-border bg-card p-3 text-xs">
                <div className="mb-2 flex items-center gap-2">
                  <HoverCard
                    content={
                      <HoverCardContent className="w-64 p-3">
                        <div className="p-2">
                          <div>
                            <p className="font-medium text-foreground">
                              Manual Reference
                            </p>
                            <p className="text-xs text-muted-foreground">
                              A field storing a unique identifier that
                              references a document in another collection. You
                              maintain this reference manually in your
                              application code.
                            </p>
                          </div>
                          <div>
                            <p className="font-medium text-foreground">DBRef</p>
                            <p className="text-xs text-muted-foreground">
                              A standardized database reference format that
                              includes both the collection name and document ID.
                            </p>
                          </div>
                          <div>
                            <p className="font-medium text-foreground">
                              Embedded
                            </p>
                            <p className="text-xs text-muted-foreground">
                              The related data is nested directly within this
                              document rather than in a separate collection.
                            </p>
                          </div>
                          <div>
                            <p className="font-medium text-foreground">
                              Array Reference
                            </p>
                            <p className="text-xs text-muted-foreground">
                              An array of identifiers referencing multiple
                              documents in another collection. Represents
                              one-to-many or many-to-many relationships.
                            </p>
                          </div>
                        </div>
                      </HoverCardContent>
                    }
                  >
                    <Info className="h-3.5 w-3.5 cursor-help text-muted-foreground hover:text-foreground" />
                  </HoverCard>
                  <span className="font-semibold">Document Relationships</span>
                </div>
                <div className="space-y-1.5">
                  {/* Relationship Types */}
                  <div className="flex items-center gap-2">
                    <div className="h-0.5 w-6 bg-blue-500" />
                    <span className="text-muted-foreground">
                      Manual Reference
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-0.5 w-6 bg-violet-500" />
                    <span className="text-muted-foreground">DBRef</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-0.5 w-6 border-b border-dashed border-cyan-500" />
                    <span className="text-muted-foreground">Embedded</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-0.5 w-6 bg-pink-500" />
                    <span className="text-muted-foreground">
                      Array Reference
                    </span>
                  </div>

                  {/* Cardinality */}
                  <div className="mt-2 border-t border-border pt-2">
                    <div className="text-muted-foreground">
                      <span className="font-medium">1:1</span> One-to-One
                    </div>
                    <div className="text-muted-foreground">
                      <span className="font-medium">1:N</span> One-to-Many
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
    </div>
  );
}
