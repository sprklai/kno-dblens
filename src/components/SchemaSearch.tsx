import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface SearchResult {
  type: "table" | "column";
  tableName: string;
  columnName?: string;
  label: string;
}

export function SchemaSearch() {
  const { schema, searchQuery, setSearchQuery, selectTable } = useSchemaStore();
  const { activeWorkspaceId } = useWorkspaceStore();
  const [localQuery, setLocalQuery] = useState(searchQuery);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(localQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [localQuery, setSearchQuery]);

  // Compute search results
  const searchResults = useMemo(() => {
    if (!localQuery || !schema) return [];

    const query = localQuery.toLowerCase();
    const results: SearchResult[] = [];

    // Search tables
    for (const table of schema.tables) {
      if (table.name.toLowerCase().includes(query)) {
        results.push({
          type: "table",
          tableName: table.name,
          label: table.name,
        });
      }

      // Search columns in this table
      const tableColumns = schema.columns.filter(
        (col) => col.table_name === table.name
      );
      for (const column of tableColumns) {
        if (column.name.toLowerCase().includes(query)) {
          results.push({
            type: "column",
            tableName: table.name,
            columnName: column.name,
            label: `${column.name} (${table.name})`,
          });
        }
      }
    }

    return results;
  }, [localQuery, schema]);

  // Open dropdown when there are results
  useEffect(() => {
    if (searchResults.length > 0 && localQuery) {
      setDropdownOpen(true);
      setSelectedIndex(-1);
    } else {
      setDropdownOpen(false);
    }
  }, [searchResults, localQuery]);

  const handleClear = () => {
    setLocalQuery("");
    setSearchQuery("");
    setDropdownOpen(false);
  };

  const handleSelectResult = (result: SearchResult) => {
    if (activeWorkspaceId) {
      selectTable(result.tableName, activeWorkspaceId);
    }
    setLocalQuery("");
    setSearchQuery("");
    setDropdownOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || searchResults.length === 0) {
      if (e.key === "Escape") {
        handleClear();
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < searchResults.length - 1 ? prev + 1 : prev
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case "Enter":
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < searchResults.length) {
          handleSelectResult(searchResults[selectedIndex]!);
        }
        break;
      case "Escape":
        e.preventDefault();
        setDropdownOpen(false);
        break;
      case "Tab":
        setDropdownOpen(false);
        break;
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative p-2">
      <div className="relative" ref={dropdownRef}>
        <Search
          className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          className="pl-9 pr-8"
          placeholder="Search tables, columns..."
          type="text"
          value={localQuery}
          onChange={(e) => {
            setLocalQuery(e.target.value);
            if (e.target.value) {
              setDropdownOpen(true);
            }
          }}
          onFocus={() => {
            if (localQuery && searchResults.length > 0) {
              setDropdownOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          aria-label="Search tables and columns"
          aria-expanded={dropdownOpen}
          aria-haspopup="listbox"
          aria-controls="search-results-list"
          aria-autocomplete="list"
          role="combobox"
        />
        {localQuery && (
          <Button
            className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2"
            size="icon"
            variant="ghost"
            onClick={handleClear}
            aria-label="Clear search"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </Button>
        )}
      </div>

      {dropdownOpen && searchResults.length > 0 && (
        <div
          id="search-results-list"
          className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md"
          role="listbox"
        >
          <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
            {searchResults.length} result{searchResults.length !== 1 ? "s" : ""}{" "}
            found
          </div>
          {searchResults.map((result, index) => (
            <button
              key={`${result.type}-${result.tableName}-${result.columnName || ""}`}
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground focus:outline-none"
              role="option"
              aria-selected={selectedIndex === index}
              onClick={() => handleSelectResult(result)}
              onMouseEnter={() => setSelectedIndex(index)}
            >
              <Search
                className="h-3 w-3 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="flex-1 truncate">{result.label}</span>
              {result.type === "column" && (
                <span className="text-xs text-muted-foreground">
                  {result.tableName}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
