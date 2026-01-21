import {
    ChevronDown,
    ChevronRight,
    Database,
    Eye,
    Hash,
    Key,
    Table2,
    Type,
} from "lucide-react";
import { memo } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ColumnMetadata, IndexMetadata, TableMetadata } from "@/types/schema";

interface SchemaTreeNodeProps {
    type: "table" | "column" | "index";
    data: TableMetadata | ColumnMetadata | IndexMetadata;
    isExpanded?: boolean;
    isSelected?: boolean;
    onToggle?: () => void;
    onClick?: () => void;
    children?: React.ReactNode;
}

export const SchemaTreeNode = memo(function SchemaTreeNode({
    type,
    data,
    isExpanded = false,
    isSelected = false,
    onToggle,
    onClick,
    children,
}: SchemaTreeNodeProps) {
    const renderIcon = () => {
        switch (type) {
            case "table":
                const tableData = data as TableMetadata;
                if (tableData.table_type === "View") {
                    return <Eye className="h-4 w-4 text-blue-500" />;
                }
                return <Table2 className="h-4 w-4 text-green-500" />;
            case "column":
                const columnData = data as ColumnMetadata;
                if (columnData.is_primary_key) {
                    return <Key className="h-4 w-4 text-yellow-500" />;
                }
                return <Type className="h-4 w-4 text-gray-500" />;
            case "index":
                return <Hash className="h-4 w-4 text-purple-500" />;
            default:
                return <Database className="h-4 w-4" />;
        }
    };

    const renderLabel = () => {
        switch (type) {
            case "table":
                return (data as TableMetadata).name;
            case "column":
                return (data as ColumnMetadata).name;
            case "index":
                return (data as IndexMetadata).name;
            default:
                return "Unknown";
        }
    };

    const renderMetadata = () => {
        switch (type) {
            case "table":
                const tableData = data as TableMetadata;
                return (
                    <div className="flex items-center gap-1">
                        {tableData.table_type !== "Table" && (
                            <Badge className="text-xs" variant="secondary">
                                {tableData.table_type}
                            </Badge>
                        )}
                        {tableData.row_count !== null && (
                            <span className="text-xs text-muted-foreground">
                                {tableData.row_count.toLocaleString()} rows
                            </span>
                        )}
                    </div>
                );
            case "column":
                const columnData = data as ColumnMetadata;
                return (
                    <div className="flex items-center gap-1">
                        <span className="text-xs text-muted-foreground">
                            {columnData.data_type}
                        </span>
                        {columnData.is_primary_key && (
                            <Badge className="text-xs" variant="default">
                                PK
                            </Badge>
                        )}
                        {!columnData.is_nullable && (
                            <Badge className="text-xs" variant="outline">
                                NOT NULL
                            </Badge>
                        )}
                    </div>
                );
            case "index":
                const indexData = data as IndexMetadata;
                return (
                    <div className="flex items-center gap-1">
                        {indexData.is_unique && (
                            <Badge className="text-xs" variant="secondary">
                                UNIQUE
                            </Badge>
                        )}
                        {indexData.is_primary && (
                            <Badge className="text-xs" variant="default">
                                PRIMARY
                            </Badge>
                        )}
                    </div>
                );
            default:
                return null;
        }
    };

    const hasChildren = type === "table" && children;

    return (
        <div className="w-full">
            <div
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent ${isSelected ? "bg-accent" : ""
                    }`}
            >
                {hasChildren && (
                    <Button
                        className="h-4 w-4 p-0"
                        size="icon"
                        variant="ghost"
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggle?.();
                        }}
                    >
                        {isExpanded ? (
                            <ChevronDown className="h-3 w-3" />
                        ) : (
                            <ChevronRight className="h-3 w-3" />
                        )}
                    </Button>
                )}
                {!hasChildren && <div className="w-4" />}

                <button
                    className="flex flex-1 items-center gap-2 text-left"
                    type="button"
                    onClick={onClick}
                >
                    {renderIcon()}
                    <span className="flex-1 truncate text-sm font-medium">
                        {renderLabel()}
                    </span>
                    {renderMetadata()}
                </button>
            </div>

            {hasChildren && isExpanded && (
                <div className="ml-6 border-l border-border pl-2">
                    {children}
                </div>
            )}
        </div>
    );
});
