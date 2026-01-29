import type {
  ColumnDef,
  ColumnFiltersState,
  PaginationState,
  SortingState,
  VisibilityState,
} from "@tanstack/react-table";

import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Eye,
  MoreHorizontal,
  Search,
  X,
} from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HoverCard, HoverCardContent } from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface TableData {
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  total_count: number;
}

interface TableDataViewProps {
  workspaceId: string;
  tableName: string;
}

const DEFAULT_PAGE_SIZE = 10;

function TruncatedCell({ value }: { value: string | number | boolean | null }) {
  const [isExpanded, setIsExpanded] = React.useState(false);
  const displayValue = value === null ? "NULL" : String(value);
  const shouldTruncate = displayValue.length > 50;

  if (!shouldTruncate) {
    return <span>{displayValue}</span>;
  }

  return (
    <HoverCard
      side="top"
      content={
        <HoverCardContent>
          <p className="mb-2 text-xs font-semibold">Full Content:</p>
          <p className="max-w-xs break-all text-xs">{displayValue}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            Click to {isExpanded ? "collapse" : "expand"}
          </p>
        </HoverCardContent>
      }
    >
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="text-left hover:bg-muted/50 rounded px-1 py-0.5 transition-colors"
      >
        {isExpanded ? displayValue : `${displayValue.slice(0, 50)}...`}
      </button>
    </HoverCard>
  );
}

export function TableDataView({ workspaceId, tableName }: TableDataViewProps) {
  const [data, setData] = React.useState<TableData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedCell, setCopiedCell] = React.useState<string | null>(null);

  // Table state
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    []
  );
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>({});
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  const fetchData = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await invoke<TableData>("query_table_command", {
        workspaceId,
        tableName,
        limit: pagination.pageSize,
        offset: pagination.pageIndex * pagination.pageSize,
      });
      setData(result);
    } catch (err) {
      setError(err as string);
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId, tableName, pagination.pageIndex, pagination.pageSize]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  const columns = React.useMemo<ColumnDef<Record<string, unknown>>[]>(
    () =>
      data?.columns.map((col) => ({
        id: col,
        accessorKey: col,
        header: ({ column }) => (
          <HoverCard
            side="bottom"
            align="center"
            content={
              <HoverCardContent>
                <p className="text-xs">Click to sort by {col}</p>
              </HoverCardContent>
            }
          >
            <button
              type="button"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === "asc")
              }
              className="flex items-center gap-2 hover:text-foreground/80 text-left"
            >
              <span className="truncate max-w-[150px]">{col}</span>
              <ArrowUpDown className="ml-2 h-3 w-3 shrink-0" />
            </button>
          </HoverCard>
        ),
        cell: ({ row }) => {
          const value = row.getValue(col);
          return (
            <TruncatedCell value={value as string | number | boolean | null} />
          );
        },
      })) ?? [],
    [data]
  );

  const tableData = React.useMemo(
    () =>
      data?.rows.map((row, idx) =>
        row.reduce(
          (acc, val, colIdx) => ({
            ...acc,
            [data.columns[colIdx]]: val,
            _rowId: `${pagination.pageIndex * pagination.pageSize + idx}`,
          }),
          {} as Record<string, unknown>
        )
      ) ?? [],
    [data, pagination.pageIndex, pagination.pageSize]
  );

  const table = useReactTable({
    data: tableData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      pagination,
    },
  });

  const totalPages = data
    ? Math.ceil(data.total_count / pagination.pageSize)
    : 0;

  const copyCellValue = React.useCallback(
    (value: unknown, columnName: string) => {
      const textValue = value === null ? "NULL" : String(value);
      navigator.clipboard.writeText(textValue);
      setCopiedCell(`${columnName}-${textValue}`);
      setTimeout(() => setCopiedCell(null), 2000);
    },
    []
  );

  if (isLoading && !data) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-border">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading table data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-destructive/50 bg-destructive/10">
        <div className="text-center">
          <p className="text-sm font-medium text-destructive">Error: {error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search all columns..."
              value={(table.getState().globalFilter ?? "") as string}
              onChange={(event) => table.setGlobalFilter(event.target.value)}
              className="pl-9 h-9"
            />
            {table.getState().globalFilter && (
              <button
                type="button"
                onClick={() => table.setGlobalFilter("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm hover:bg-muted p-0.5"
              >
                <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
              </button>
            )}
          </div>
          {table.getState().globalFilter && (
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {table.getFilteredRowModel().rows.length} results
            </span>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-9">
              <Eye className="mr-2 h-4 w-4" />
              Columns
              <span className="ml-2 text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                {table.getVisibleLeafColumns().length}/
                {table.getAllColumns().length}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-[200px] max-h-[300px] overflow-y-auto"
          >
            <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {table
              .getAllColumns()
              .filter((column) => column.getCanHide())
              .map((column) => {
                return (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    className="capitalize text-xs"
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) =>
                      column.toggleVisibility(!!value)
                    }
                  >
                    <span className="truncate">{column.id as string}</span>
                  </DropdownMenuCheckboxItem>
                );
              })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Table */}
      <div className="rounded-lg border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/50">
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent">
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      className="h-10 px-3 text-xs font-semibold text-foreground"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="hover:bg-muted/50 data-[state=selected]:bg-muted"
                  >
                    {row.getVisibleCells().map((cell) => {
                      const cellKey = `${cell.column.id}-${String(cell.getValue())}`;
                      return (
                        <TableCell
                          key={cell.id}
                          className="px-3 py-2 text-xs group relative max-w-[300px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              {flexRender(
                                cell.column.columnDef.cell,
                                cell.getContext()
                              )}
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                  <MoreHorizontal className="h-3 w-3" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                className="w-[180px]"
                              >
                                <DropdownMenuItem
                                  onClick={() =>
                                    copyCellValue(
                                      cell.getValue(),
                                      String(cell.column.id)
                                    )
                                  }
                                  className="text-xs"
                                >
                                  <Copy className="mr-2 h-3 w-3" />
                                  {copiedCell === cellKey
                                    ? "Copied!"
                                    : "Copy value"}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-32 text-center text-muted-foreground"
                  >
                    <div className="flex flex-col items-center gap-2">
                      <Search className="h-8 w-8 opacity-50" />
                      <p className="text-sm">No results found</p>
                      {table.getState().globalFilter && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => table.setGlobalFilter("")}
                          className="text-xs"
                        >
                          Clear search
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between gap-4 px-1">
        <div className="text-xs text-muted-foreground">
          Showing{" "}
          <span className="font-medium text-foreground">
            {table.getFilteredRowModel().rows.length === 0
              ? "0"
              : `${pagination.pageIndex * pagination.pageSize + 1}`}
          </span>
          {" to "}
          <span className="font-medium text-foreground">
            {Math.min(
              (pagination.pageIndex + 1) * pagination.pageSize,
              table.getFilteredRowModel().rows.length
            )}
          </span>
          {" of "}
          <span className="font-medium text-foreground">
            {table.getFilteredRowModel().rows.length}
          </span>
          {" rows"}
          {data?.total_count && data.total_count > pagination.pageSize && (
            <>
              <span className="mx-1">•</span>
              <span className="font-medium text-foreground">
                {data.total_count}
              </span>
              {" total"}
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage() || isLoading}
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage() || isLoading}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <div className="flex items-center gap-1 px-2">
              <span className="text-xs font-medium">
                Page {pagination.pageIndex + 1} of {totalPages || 1}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage() || isLoading}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => table.setPageIndex(totalPages - 1)}
              disabled={!table.getCanNextPage() || isLoading}
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Rows</span>
            <select
              value={pagination.pageSize}
              onChange={(e) => {
                table.setPageSize(Number(e.target.value));
              }}
              className="h-8 rounded-md border border-input bg-background px-2 py-1 text-xs shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {[5, 10, 20, 30, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
