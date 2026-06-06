import { Handle, Position } from "reactflow";

import type { TableMetadata, ColumnMetadata } from "@/types/schema";

import { useContainerTerm } from "@/hooks/use-terminology";
import { Key, Table2, Eye } from "@/lib/icons";
import { cn } from "@/lib/utils";

interface ERDTableNodeData {
  table: TableMetadata;
  columns: ColumnMetadata[];
  isSelected: boolean;
  isHighlighted?: boolean;
  isDimmed?: boolean;
  // Dynamic color props from settings
  backgroundColor?: string;
  borderColor?: string;
}

export function ERDTableNode({ data }: { data: ERDTableNodeData }) {
  const {
    table,
    columns,
    isSelected,
    isHighlighted,
    isDimmed,
    backgroundColor,
    borderColor,
  } = data;

  const containerTerm = useContainerTerm();
  const pkColumns = columns.filter((col) => col.is_primary_key);
  const regularColumns = columns.filter((col) => !col.is_primary_key);

  // Build dynamic style object for custom colors
  const nodeStyle: React.CSSProperties = {};
  if (backgroundColor) {
    nodeStyle.backgroundColor = backgroundColor;
  }
  if (borderColor && !isSelected) {
    nodeStyle.borderColor = borderColor;
  }

  return (
    <div
      className={cn(
        "min-w-[180px] max-w-[240px] rounded-lg border-2 shadow-sm transition-opacity duration-200",
        !backgroundColor && "bg-card",
        isSelected
          ? "border-primary shadow-md"
          : isHighlighted
            ? "border-primary/70 shadow-sm"
            : "border-border hover:border-primary/50",
        isDimmed && "opacity-20 pointer-events-none"
      )}
      style={nodeStyle}
    >
      {/* Table Header */}
      <div
        className={cn(
          "flex items-center gap-2 rounded-t-lg border-b px-3 py-2",
          isSelected
            ? "bg-primary/10 border-primary/20"
            : "bg-muted/50 border-border"
        )}
      >
        {table.table_type === "View" ? (
          <Eye className="h-4 w-4 text-muted-foreground" />
        ) : (
          <Table2 className="h-4 w-4 text-muted-foreground" />
        )}
        <div className="flex-1">
          <div className="font-semibold text-sm">{table.name}</div>
          <div className="text-xs text-muted-foreground">
            {table.table_type === "View" ? "View" : containerTerm}
          </div>
        </div>
      </div>

      {/* Columns List */}
      <div className="max-h-[400px] overflow-auto px-3 py-2">
        {/* Primary Keys */}
        {pkColumns.length > 0 && (
          <div className="space-y-1">
            {pkColumns.map((column) => (
              <div
                key={column.name}
                className="flex items-center gap-2 text-xs"
              >
                <Key className="h-3 w-3 shrink-0 text-amber-500" />
                <span className="font-medium">{column.name}</span>
                <Handle
                  type="source"
                  position={Position.Right}
                  id={`${column.name}-source`}
                  className="!right-[-6px] !h-2 !w-2 !border-2 !border-background !bg-primary"
                />
                <Handle
                  type="target"
                  position={Position.Left}
                  id={`${column.name}-target`}
                  className="!left-[-6px] !h-2 !w-2 !border-2 !border-background !bg-primary"
                />
              </div>
            ))}
          </div>
        )}

        {/* Regular Columns */}
        {regularColumns.length > 0 && (
          <div className={cn("space-y-1", pkColumns.length > 0 && "mt-2")}>
            {regularColumns.map((column) => (
              <div
                key={column.name}
                className="flex items-center gap-2 text-xs"
              >
                <div className="h-3 w-3 shrink-0" />{" "}
                {/* Spacer for alignment */}
                <span className="flex-1">{column.name}</span>
                <Handle
                  type="source"
                  position={Position.Right}
                  id={`${column.name}-source`}
                  className="!right-[-6px] !h-2 !w-2 !border-2 !border-background !bg-muted-foreground"
                />
                <Handle
                  type="target"
                  position={Position.Left}
                  id={`${column.name}-target`}
                  className="!left-[-6px] !h-2 !w-2 !border-2 !border-background !bg-muted-foreground"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom edge handles */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-source"
        className="!bottom-[-6px] !h-2 !w-2 !border-2 !border-background !bg-primary"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="top-target"
        className="!top-[-6px] !h-2 !w-2 !border-2 !border-background !bg-primary"
      />
    </div>
  );
}
