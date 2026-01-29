import { Search, Filter, Maximize2, Minimize2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

interface ERDControlsProps {
  filterQuery: string;
  onFilterChange: (query: string) => void;
  showTablesOnly: boolean;
  onShowTablesOnlyChange: (show: boolean) => void;
  showOnlyWithRelationships: boolean;
  onShowOnlyWithRelationshipsChange: (show: boolean) => void;
  onFitView: () => void;
  onResetLayout: () => void;
}

export function ERDControls({
  filterQuery,
  onFilterChange,
  showTablesOnly,
  onShowTablesOnlyChange,
  showOnlyWithRelationships,
  onShowOnlyWithRelationshipsChange,
  onFitView,
  onResetLayout,
}: ERDControlsProps) {
  return (
    <div className="flex items-center gap-2 border-b border-border bg-card p-3">
      {/* Search/Filter */}
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          placeholder="Filter tables..."
          value={filterQuery}
          onChange={(e) => onFilterChange(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Filter Options */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            <Filter className="mr-2 h-4 w-4" />
            Filters
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuCheckboxItem
            checked={showTablesOnly}
            onCheckedChange={onShowTablesOnlyChange}
          >
            Tables only (hide views)
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={showOnlyWithRelationships}
            onCheckedChange={onShowOnlyWithRelationshipsChange}
          >
            Only with relationships
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Layout Controls */}
      <Button variant="outline" size="sm" onClick={onFitView}>
        <Maximize2 className="mr-2 h-4 w-4" />
        Fit View
      </Button>
      <Button variant="outline" size="sm" onClick={onResetLayout}>
        <Minimize2 className="mr-2 h-4 w-4" />
        Reset Layout
      </Button>
    </div>
  );
}
