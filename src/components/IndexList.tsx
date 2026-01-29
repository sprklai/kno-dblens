import { Database, Key } from "lucide-react";

import type { IndexMetadata } from "@/types/schema";

import { Badge } from "@/components/ui/badge";

interface IndexListProps {
  indexes: IndexMetadata[];
}

export function IndexList({ indexes }: IndexListProps) {
  if (indexes.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
        No indexes found
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="border-b border-border bg-muted/50">
          <tr className="text-left">
            <th className="px-4 py-3 font-semibold text-foreground">Name</th>
            <th className="px-4 py-3 font-semibold text-foreground">Columns</th>
            <th className="px-4 py-3 font-semibold text-foreground">Type</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {indexes.map((index, idx) => (
            <tr
              key={index.name}
              className={`transition-colors hover:bg-accent/50 ${
                idx % 2 === 0 ? "bg-background" : "bg-muted/20"
              }`}
            >
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  {index.is_primary ? (
                    <Key
                      className="h-4 w-4 text-amber-700 dark:text-amber-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Database
                      className="h-4 w-4 text-blue-700 dark:text-blue-400"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-mono font-semibold type-code">
                    {index.name}
                  </span>
                </div>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {index.columns.map((col) => (
                    <code
                      key={col}
                      className="rounded-md bg-blue-100 px-2 py-1 font-mono text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                    >
                      {col}
                    </code>
                  ))}
                </div>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {index.is_primary && (
                    <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:hover:bg-amber-900/50">
                      PRIMARY KEY
                    </Badge>
                  )}
                  {index.is_unique && !index.is_primary && (
                    <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:hover:bg-blue-900/50">
                      UNIQUE
                    </Badge>
                  )}
                  {!index.is_unique && !index.is_primary && (
                    <Badge
                      className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-400"
                      variant="outline"
                    >
                      INDEX
                    </Badge>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
