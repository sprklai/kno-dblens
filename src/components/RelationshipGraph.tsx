import { useCallback, useEffect } from "react";
import ReactFlow, {
    Background,
    Controls,
    MiniMap,
    Node,
    Edge,
    useNodesState,
    useEdgesState,
    MarkerType,
    Position,
} from "reactflow";
import "reactflow/dist/style.css";

import { useSchemaStore } from "@/stores/schema-store";
import type { RelationshipMetadata } from "@/types/schema";

const nodeWidth = 200;
const nodeHeight = 60;

export function RelationshipGraph() {
    const { schema, selectedTableName, selectTable } = useSchemaStore();
    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);

    // Convert schema to nodes and edges
    useEffect(() => {
        if (!schema) {
            setNodes([]);
            setEdges([]);
            return;
        }

        // Create nodes from tables
        const newNodes: Node[] = schema.tables.map((table, index) => {
            const col = index % 4;
            const row = Math.floor(index / 4);

            return {
                id: table.name,
                type: "default",
                position: {
                    x: col * (nodeWidth + 100),
                    y: row * (nodeHeight + 100),
                },
                data: {
                    label: (
                        <div className="text-center">
                            <div className="font-semibold">{table.name}</div>
                            <div className="text-xs text-muted-foreground">
                                {table.table_type}
                                {table.row_count !== null &&
                                    ` • ${table.row_count} rows`}
                            </div>
                        </div>
                    ),
                },
                style: {
                    background:
                        selectedTableName === table.name
                            ? "hsl(var(--primary))"
                            : "hsl(var(--background))",
                    border:
                        selectedTableName === table.name
                            ? "2px solid hsl(var(--primary))"
                            : "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    padding: "10px",
                    width: nodeWidth,
                    color:
                        selectedTableName === table.name
                            ? "hsl(var(--primary-foreground))"
                            : "hsl(var(--foreground))",
                },
                sourcePosition: Position.Right,
                targetPosition: Position.Left,
            };
        });

        // Create edges from relationships
        const newEdges: Edge[] = schema.relationships.map((rel) => {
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

            const getEdgeLabel = (relationship: RelationshipMetadata) => {
                const typeMap: Record<string, string> = {
                    OneToOne: "1:1",
                    OneToMany: "1:N",
                    ManyToOne: "N:1",
                    ManyToMany: "N:N",
                };
                let label = typeMap[relationship.relationship_type] || "";

                if (!relationship.is_explicit && relationship.confidence) {
                    label += ` (${Math.round(relationship.confidence * 100)}%)`;
                }

                return label;
            };

            return {
                id: rel.id,
                source: rel.from_table,
                target: rel.to_table,
                label: getEdgeLabel(rel),
                labelStyle: {
                    fontSize: 10,
                    fill: getEdgeColor(rel),
                },
                labelBgStyle: {
                    fill: "hsl(var(--background))",
                },
                style: getEdgeStyle(rel),
                markerEnd: {
                    type: MarkerType.ArrowClosed,
                    color: getEdgeColor(rel),
                },
                animated: !rel.is_explicit,
            };
        });

        setNodes(newNodes);
        setEdges(newEdges);
    }, [schema, selectedTableName, setNodes, setEdges]);

    const onNodeClick = useCallback(
        (_event: React.MouseEvent, node: Node) => {
            selectTable(node.id);
        },
        [selectTable]
    );

    if (!schema) {
        return (
            <div className="flex h-full items-center justify-center p-8 text-center">
                <p className="text-sm text-muted-foreground">
                    No schema loaded. Connect to a database to view the
                    relationship graph.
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
        <div className="h-full w-full">
            <ReactFlow
                edges={edges}
                fitView
                nodes={nodes}
                onEdgesChange={onEdgesChange}
                onNodeClick={onNodeClick}
                onNodesChange={onNodesChange}
            >
                <Background />
                <Controls />
                <MiniMap
                    nodeColor={(node) => {
                        if (node.id === selectedTableName) {
                            return "hsl(var(--primary))";
                        }
                        return "hsl(var(--muted))";
                    }}
                    nodeStrokeWidth={3}
                    zoomable
                    pannable
                />
            </ReactFlow>
        </div>
    );
}
