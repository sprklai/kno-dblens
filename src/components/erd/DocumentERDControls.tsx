import {
  Search,
  Filter,
  Maximize2,
  Minimize2,
  X,
  Settings,
  Loader2,
} from "@/lib/icons";

import type { LayoutAlgorithm } from "@/lib/erd/types";
import type { CollectionType, DocumentRelationshipType } from "@/types/schema";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getAvailableLayoutEngines } from "@/lib/erd/layout-engine";
import { cn } from "@/lib/utils";

interface DocumentERDControlsProps {
  filterQuery: string;
  onFilterChange: (query: string) => void;
  collectionTypeFilter: CollectionType[];
  onCollectionTypeFilterChange: (types: CollectionType[]) => void;
  relationshipTypeFilter: DocumentRelationshipType[];
  onRelationshipTypeFilterChange: (types: DocumentRelationshipType[]) => void;
  showOnlyWithRelationships: boolean;
  onShowOnlyWithRelationshipsChange: (show: boolean) => void;
  showEmbeddedRelationships: boolean;
  onShowEmbeddedRelationshipsChange: (show: boolean) => void;
  onFitView: () => void;
  onResetLayout: () => void;
  // Layout props
  currentLayout?: LayoutAlgorithm;
  onLayoutChange?: (algorithm: LayoutAlgorithm) => void;
  onOpenSettings?: () => void;
  isLayoutLoading?: boolean;
}

const COLLECTION_TYPES: { value: CollectionType; label: string }[] = [
  { value: "Collection", label: "Collections" },
  { value: "View", label: "Views" },
  { value: "TimeSeries", label: "Time Series" },
  { value: "Capped", label: "Capped" },
];

const RELATIONSHIP_TYPES: { value: DocumentRelationshipType; label: string }[] =
  [
    { value: "ManualReference", label: "Manual Reference" },
    { value: "DbRef", label: "DBRef" },
    { value: "Embedded", label: "Embedded" },
    { value: "ArrayReference", label: "Array Reference" },
  ];

export function DocumentERDControls({
  filterQuery,
  onFilterChange,
  collectionTypeFilter,
  onCollectionTypeFilterChange,
  relationshipTypeFilter,
  onRelationshipTypeFilterChange,
  showOnlyWithRelationships,
  onShowOnlyWithRelationshipsChange,
  showEmbeddedRelationships,
  onShowEmbeddedRelationshipsChange,
  onFitView,
  onResetLayout,
  currentLayout = "dagre",
  onLayoutChange,
  onOpenSettings,
  isLayoutLoading = false,
}: DocumentERDControlsProps) {
  const layoutEngines = getAvailableLayoutEngines();
  const layoutOptions = layoutEngines.map((engine) => ({
    value: engine.name,
    label: engine.displayName,
  }));
  // Toggle collection type in filter
  const toggleCollectionType = (type: CollectionType) => {
    if (collectionTypeFilter.includes(type)) {
      onCollectionTypeFilterChange(
        collectionTypeFilter.filter((t) => t !== type)
      );
    } else {
      onCollectionTypeFilterChange([...collectionTypeFilter, type]);
    }
  };

  // Toggle relationship type in filter
  const toggleRelationshipType = (type: DocumentRelationshipType) => {
    if (relationshipTypeFilter.includes(type)) {
      onRelationshipTypeFilterChange(
        relationshipTypeFilter.filter((t) => t !== type)
      );
    } else {
      onRelationshipTypeFilterChange([...relationshipTypeFilter, type]);
    }
  };

  // Count active filters
  const activeFilterCount =
    (collectionTypeFilter.length < COLLECTION_TYPES.length ? 1 : 0) +
    (relationshipTypeFilter.length < RELATIONSHIP_TYPES.length ? 1 : 0) +
    (showOnlyWithRelationships ? 1 : 0) +
    (!showEmbeddedRelationships ? 1 : 0);

  return (
    <div className="flex items-center gap-2 border-b border-border bg-card p-3">
      {/* Search/Filter */}
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          placeholder="Filter collections..."
          value={filterQuery}
          onChange={(e) => onFilterChange(e.target.value)}
          className={cn("pl-9", filterQuery && "pr-9")}
        />
        {filterQuery && (
          <button
            type="button"
            onClick={() => onFilterChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label="Clear filter"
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
            {activeFilterCount > 0 && (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          {/* Collection Type Filters */}
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Collection Types
          </DropdownMenuLabel>
          {COLLECTION_TYPES.map((type) => (
            <DropdownMenuCheckboxItem
              key={type.value}
              checked={collectionTypeFilter.includes(type.value)}
              onCheckedChange={() => toggleCollectionType(type.value)}
            >
              {type.label}
            </DropdownMenuCheckboxItem>
          ))}

          <DropdownMenuSeparator />

          {/* Relationship Type Filters */}
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Relationship Types
          </DropdownMenuLabel>
          {RELATIONSHIP_TYPES.map((type) => (
            <DropdownMenuCheckboxItem
              key={type.value}
              checked={relationshipTypeFilter.includes(type.value)}
              onCheckedChange={() => toggleRelationshipType(type.value)}
            >
              {type.label}
            </DropdownMenuCheckboxItem>
          ))}

          <DropdownMenuSeparator />

          {/* Display Options */}
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Display Options
          </DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={showOnlyWithRelationships}
            onCheckedChange={onShowOnlyWithRelationshipsChange}
          >
            Only with relationships
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={showEmbeddedRelationships}
            onCheckedChange={onShowEmbeddedRelationshipsChange}
          >
            Show embedded relationships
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
