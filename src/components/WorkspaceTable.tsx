import type { ColumnDef } from "@tanstack/react-table";

import type { Workspace } from "@/types/workspace";

import { Button } from "@/components/ui/button";

export const workspaceColumns: ColumnDef<Workspace>[] = [
  {
    accessorKey: "name",
    header: "Name",
    cell: ({ row }) => (
      <div className="font-medium">{row.getValue("name")}</div>
    ),
  },
  {
    accessorKey: "database_type",
    header: "Database Type",
    cell: ({ row }) => (
      <div className="capitalize">{row.getValue("database_type")}</div>
    ),
  },
  {
    accessorKey: "created_at",
    header: "Created At",
    cell: ({ row }) => (
      <div>{new Date(row.getValue("created_at")).toLocaleDateString()}</div>
    ),
  },
  {
    accessorKey: "last_accessed",
    header: "Last Accessed",
    cell: ({ row }) => (
      <div>{new Date(row.getValue("last_accessed")).toLocaleString()}</div>
    ),
  },
  {
    id: "actions",
    header: "Actions",
    cell: () => (
      <Button variant="ghost" size="sm">
        View
      </Button>
    ),
  },
];
