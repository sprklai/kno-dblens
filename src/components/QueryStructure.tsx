import { Table, Filter, Link, Group, ArrowUpDown } from "lucide-react";

interface QueryStructureProps {
  structure: {
    tables: string[];
    joins?: Array<{
      type: string;
      table: string;
      condition: string;
    }>;
    filters?: Array<{
      column: string;
      operator: string;
      value: string;
    }>;
    aggregations?: Array<{
      function: string;
      column: string;
      alias?: string;
    }>;
    groupBy?: string[];
    orderBy?: Array<{
      column: string;
      direction: "ASC" | "DESC";
    }>;
    limit?: number;
    offset?: number;
  };
}

export function QueryStructure({ structure }: QueryStructureProps) {
  const {
    tables,
    joins = [],
    filters = [],
    aggregations = [],
    groupBy = [],
    orderBy = [],
    limit,
    offset,
  } = structure;

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
          <Table className="h-4 w-4" />
          Tables
        </h4>
        <div className="space-y-1">
          {tables.map((table, index) => (
            <div
              key={index}
              className="px-3 py-2 bg-blue-50 border border-blue-200 rounded text-sm font-mono"
            >
              {table}
            </div>
          ))}
        </div>
      </div>

      {joins.length > 0 && (
        <div>
          <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
            <Link className="h-4 w-4" />
            Joins
          </h4>
          <div className="space-y-2">
            {joins.map((join, index) => (
              <div
                key={index}
                className="px-3 py-2 bg-purple-50 border border-purple-200 rounded"
              >
                <div className="text-xs font-semibold text-purple-700 uppercase mb-1">
                  {join.type}
                </div>
                <div className="text-sm font-mono">{join.table}</div>
                <div className="text-xs text-gray-600 mt-1">
                  ON {join.condition}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {filters.length > 0 && (
        <div>
          <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
            <Filter className="h-4 w-4" />
            Filters (WHERE)
          </h4>
          <div className="space-y-1">
            {filters.map((filter, index) => (
              <div
                key={index}
                className="px-3 py-2 bg-green-50 border border-green-200 rounded text-sm"
              >
                <span className="font-mono">{filter.column}</span>
                <span className="mx-2 text-gray-500">{filter.operator}</span>
                <span className="font-mono text-green-700">{filter.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {aggregations.length > 0 && (
        <div>
          <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
            <Group className="h-4 w-4" />
            Aggregations
          </h4>
          <div className="space-y-1">
            {aggregations.map((agg, index) => (
              <div
                key={index}
                className="px-3 py-2 bg-orange-50 border border-orange-200 rounded text-sm"
              >
                <span className="font-semibold text-orange-700">
                  {agg.function}
                </span>
                <span className="mx-1">(</span>
                <span className="font-mono">{agg.column}</span>
                <span>)</span>
                {agg.alias && (
                  <span className="ml-2 text-gray-500">as {agg.alias}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {groupBy.length > 0 && (
        <div>
          <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
            <Group className="h-4 w-4" />
            Group By
          </h4>
          <div className="flex flex-wrap gap-2">
            {groupBy.map((column, index) => (
              <div
                key={index}
                className="px-3 py-1 bg-gray-100 border border-gray-300 rounded text-sm font-mono"
              >
                {column}
              </div>
            ))}
          </div>
        </div>
      )}

      {orderBy.length > 0 && (
        <div>
          <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
            <ArrowUpDown className="h-4 w-4" />
            Order By
          </h4>
          <div className="space-y-1">
            {orderBy.map((order, index) => (
              <div
                key={index}
                className="px-3 py-2 bg-indigo-50 border border-indigo-200 rounded text-sm"
              >
                <span className="font-mono">{order.column}</span>
                <span className="ml-2 text-xs font-semibold text-indigo-700">
                  {order.direction}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(limit !== undefined || offset !== undefined) && (
        <div>
          <h4 className="text-sm font-medium mb-2">Pagination</h4>
          <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded text-sm">
            {limit !== undefined && <div>LIMIT: {limit}</div>}
            {offset !== undefined && <div>OFFSET: {offset}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
