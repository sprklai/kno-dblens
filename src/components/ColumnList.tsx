import { Key } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { ColumnMetadata } from "@/types/schema";

interface ColumnListProps {
    columns: ColumnMetadata[];
}

export function ColumnList({ columns }: ColumnListProps) {
    if (columns.length === 0) {
        return (
            <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
                No columns found
            </div>
        );
    }

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead className="border-b border-border">
                    <tr className="text-left">
                        <th className="px-4 py-2 font-medium">Name</th>
                        <th className="px-4 py-2 font-medium">Type</th>
                        <th className="px-4 py-2 font-medium">Constraints</th>
                        <th className="px-4 py-2 font-medium">Default</th>
                    </tr>
                </thead>
                <tbody>
                    {columns.map((column) => (
                        <tr
                            key={column.name}
                            className="border-b border-border hover:bg-accent"
                        >
                            <td className="px-4 py-2">
                                <div className="flex items-center gap-2">
                                    {column.is_primary_key && (
                                        <Key className="h-3 w-3 text-yellow-500" />
                                    )}
                                    <span className="font-mono font-medium">
                                        {column.name}
                                    </span>
                                </div>
                            </td>
                            <td className="px-4 py-2">
                                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                                    {column.data_type}
                                </code>
                            </td>
                            <td className="px-4 py-2">
                                <div className="flex flex-wrap gap-1">
                                    {column.is_primary_key && (
                                        <Badge variant="default">PRIMARY KEY</Badge>
                                    )}
                                    {!column.is_nullable && (
                                        <Badge variant="outline">NOT NULL</Badge>
                                    )}
                                    {/* Note: FK detection would require relationship data */}
                                </div>
                            </td>
                            <td className="px-4 py-2">
                                {column.default_value ? (
                                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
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
