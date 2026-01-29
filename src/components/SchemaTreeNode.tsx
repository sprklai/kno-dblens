import {
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Eye,
  Hash,
  Info,
  Key,
  Sparkles,
  Table2,
  Type,
} from "lucide-react";
import { memo, useCallback, useState } from "react";

import type {
  ColumnMetadata,
  IndexMetadata,
  TableMetadata,
} from "@/types/schema";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

interface SchemaTreeNodeProps {
  type: "table" | "column" | "index";
  data: TableMetadata | ColumnMetadata | IndexMetadata;
  isExpanded?: boolean;
  isSelected?: boolean;
  onToggle?: () => void;
  onClick?: () => void;
  onExplain?: (
    entityType: string,
    entityName: string,
    parentName?: string
  ) => void;
  onViewDetails?: () => void;
  children?: React.ReactNode;
}

export const SchemaTreeNode = memo(function SchemaTreeNode({
  type,
  data,
  isExpanded = false,
  isSelected = false,
  onToggle,
  onClick,
  onExplain,
  onViewDetails,
  children,
}: SchemaTreeNodeProps) {
  const [copySuccess, setCopySuccess] = useState(false);

  const renderIcon = () => {
    switch (type) {
      case "table":
        const tableData = data as TableMetadata;
        if (tableData.table_type === "View") {
          return (
            <Eye
              className="h-4 w-4 text-blue-700 dark:text-blue-400"
              aria-hidden="true"
            />
          );
        }
        return (
          <Table2
            className="h-4 w-4 text-green-700 dark:text-green-400"
            aria-hidden="true"
          />
        );
      case "column":
        const columnData = data as ColumnMetadata;
        if (columnData.is_primary_key) {
          return (
            <Key
              className="h-4 w-4 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
          );
        }
        return <Type className="h-4 w-4 text-gray-500" aria-hidden="true" />;
      case "index":
        return (
          <Hash
            className="h-4 w-4 text-purple-700 dark:text-purple-400"
            aria-hidden="true"
          />
        );
      default:
        return <Database className="h-4 w-4" aria-hidden="true" />;
    }
  };

  const getName = useCallback(() => {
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
  }, [type, data]);

  const getFullName = useCallback(() => {
    switch (type) {
      case "table":
        return (data as TableMetadata).name;
      case "column":
        const colData = data as ColumnMetadata;
        return `${colData.table_name}.${colData.name}`;
      case "index":
        const indexData = data as IndexMetadata;
        return `${indexData.table_name}.${indexData.name}`;
      default:
        return "Unknown";
    }
  }, [type, data]);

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

  const handleCopyName = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(getFullName());
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  }, [getFullName]);

  const handleExplain = useCallback(() => {
    if (!onExplain) return;

    const name = getName();
    if (type === "column") {
      const colData = data as ColumnMetadata;
      onExplain("column", name, colData.table_name);
    } else {
      onExplain(type, name);
    }
  }, [type, data, getName, onExplain]);

  const hasChildren = type === "table" && children;

  const nodeContent = (
    <div
      className="w-full"
      role="treeitem"
      aria-expanded={hasChildren ? isExpanded : undefined}
      aria-selected={isSelected}
      tabIndex={isSelected ? 0 : -1}
    >
      <div
        className={`flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent ${
          isSelected ? "bg-accent" : ""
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
            aria-label={
              isExpanded ? `Collapse ${getName()}` : `Expand ${getName()}`
            }
            tabIndex={-1}
          >
            {isExpanded ? (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            )}
          </Button>
        )}
        {!hasChildren && <div className="w-4" />}

        <button
          className="flex flex-1 items-center gap-2 text-left"
          type="button"
          onClick={onClick}
          aria-label={`${type}: ${getName()}`}
        >
          {renderIcon()}
          <span className="flex-1 truncate text-sm font-medium">
            {getName()}
          </span>
          {renderMetadata()}
        </button>
      </div>

      {hasChildren && isExpanded && (
        <div className="ml-6 border-l border-border pl-2" role="group">
          {children}
        </div>
      )}
    </div>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger>{nodeContent}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuLabel>
          {type === "table" ? "Table" : type === "column" ? "Column" : "Index"}:{" "}
          {getName()}
        </ContextMenuLabel>
        <ContextMenuSeparator />

        {(type === "table" || type === "column") && onExplain && (
          <ContextMenuItem onClick={handleExplain}>
            <Sparkles
              className="h-4 w-4 mr-2 text-primary"
              aria-hidden="true"
            />
            Explain This
          </ContextMenuItem>
        )}

        {type === "table" && onViewDetails && (
          <ContextMenuItem onClick={onViewDetails}>
            <Info className="h-4 w-4 mr-2" aria-hidden="true" />
            View Details
          </ContextMenuItem>
        )}

        <ContextMenuItem onClick={handleCopyName}>
          <Copy className="h-4 w-4 mr-2" aria-hidden="true" />
          {copySuccess ? "Copied!" : "Copy Name"}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
});
