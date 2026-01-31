import { Key } from "@/lib/icons";

import type { ColumnMetadata } from "@/types/schema";

import { Badge } from "@/components/ui/badge";
import { useNoAttributesMessage } from "@/hooks/use-terminology";

interface ColumnListProps {
  columns: ColumnMetadata[];
}

export function ColumnList({ columns }: ColumnListProps) {
  const noAttributesMessage = useNoAttributesMessage();

  if (columns.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
        {noAttributesMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="border-b border-border bg-muted/50">
          <tr className="text-left">
            <th className="px-4 py-3 font-semibold text-foreground">Name</th>
            <th className="px-4 py-3 font-semibold text-foreground">Type</th>
            <th className="px-4 py-3 font-semibold text-foreground">
              Constraints
            </th>
            <th className="px-4 py-3 font-semibold text-foreground">Default</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {columns.map((column, index) => (
            <tr
              key={column.name}
              className={`transition-colors hover:bg-accent/50 ${
                index % 2 === 0 ? "bg-background" : "bg-muted/20"
              }`}
            >
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  {column.is_primary_key && (
                    <Key
                      className="h-4 w-4 text-amber-700 dark:text-amber-400"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-mono font-semibold type-code">
                    {column.name}
                  </span>
                </div>
              </td>
              <td className="px-4 py-3">
                <code className="rounded-md bg-blue-100 px-2 py-1 font-mono text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                  {column.data_type}
                </code>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {column.is_primary_key && (
                    <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:hover:bg-amber-900/50">
                      PRIMARY KEY
                    </Badge>
                  )}
                  {!column.is_nullable && (
                    <Badge
                      className="border-rose-300 text-rose-700 dark:border-rose-700 dark:text-rose-400"
                      variant="outline"
                    >
                      NOT NULL
                    </Badge>
                  )}
                </div>
              </td>
              <td className="px-4 py-3">
                {column.default_value ? (
                  <code className="rounded-md bg-emerald-100 px-2 py-1 font-mono text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                    {column.default_value}
                  </code>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
