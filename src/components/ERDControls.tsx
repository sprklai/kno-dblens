import {
  Search,
  Filter,
  Maximize2,
  Minimize2,
  Settings,
  Loader2,
  X,
} from "@/lib/icons";

import type { LayoutAlgorithm } from "@/lib/erd/types";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useContainerTerm } from "@/hooks/use-terminology";
import { getAvailableLayoutEngines } from "@/lib/erd/layout-engine";
import { cn } from "@/lib/utils";

interface ERDControlsProps {
  filterQuery: string;
  onFilterChange: (query: string) => void;
  showTablesOnly: boolean;
  onShowTablesOnlyChange: (show: boolean) => void;
  showOnlyWithRelationships: boolean;
  onShowOnlyWithRelationshipsChange: (show: boolean) => void;
  onFitView: () => void;
  onResetLayout: () => void;
  // New props for layout options
  currentLayout?: LayoutAlgorithm;
  onLayoutChange?: (algorithm: LayoutAlgorithm) => void;
  onOpenSettings?: () => void;
  isLayoutLoading?: boolean;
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
  currentLayout = "dagre",
  onLayoutChange,
  onOpenSettings,
  isLayoutLoading = false,
}: ERDControlsProps) {
  const containerTermPlural = useContainerTerm(true);
  const layoutEngines = getAvailableLayoutEngines();
  const layoutOptions = layoutEngines.map((engine) => ({
    value: engine.name,
    label: engine.displayName,
  }));

  return (
    <div className="flex items-center gap-2 border-b border-border bg-card p-3">
      {/* Search/Filter */}
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          placeholder={`Filter ${containerTermPlural.toLowerCase()}...`}
          value={filterQuery}
          onChange={(e) => onFilterChange(e.target.value)}
          className={cn("pl-9", filterQuery && "pr-9")}
        />
        {filterQuery && (
          <button
            type="button"
            onClick={() => onFilterChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Layout Algorithm Selector */}
      {onLayoutChange && (
        <div className="flex items-center gap-2">
          <Select
            value={currentLayout}
            onValueChange={(value) => onLayoutChange(value as LayoutAlgorithm)}
            options={layoutOptions}
            className="w-[160px]"
            disabled={isLayoutLoading}
          />
          {isLayoutLoading && (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>
      )}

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
            {containerTermPlural} only (hide views)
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

      {/* Settings Button */}
      {onOpenSettings && (
        <Button variant="outline" size="sm" onClick={onOpenSettings}>
          <Settings className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
