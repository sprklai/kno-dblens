/**
 * Document View component for document databases.
 *
 * Displays documents as expandable JSON cards with syntax highlighting.
 * Supports any document database paradigm (MongoDB, CouchDB, etc.) that
 * implements the query_collection_documents_command.
 */
import { invoke } from "@tauri-apps/api/core";
import * as React from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import {
  oneDark,
  oneLight,
} from "react-syntax-highlighter/dist/esm/styles/prism";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useItemTerm } from "@/hooks/use-terminology";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  FileJson,
  Loader2,
  Search,
  X,
} from "@/lib/icons";

interface CollectionData {
  documents: Array<Record<string, unknown>>;
  totalCount: number;
  fieldNames: string[];
}

interface DocumentViewProps {
  workspaceId: string;
  /** Name of the container (collection/bucket/etc.) to display documents from */
  containerName: string;
}

const DEFAULT_PAGE_SIZE = 10;

/**
 * Hook to detect dark mode
 */
function useIsDarkMode(): boolean {
  const [isDark, setIsDark] = React.useState(() =>
    document.documentElement.classList.contains("dark")
  );

  React.useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

/**
 * Document card component with expand/collapse and copy functionality.
 */
function DocumentCard({
  document,
  index,
  searchQuery,
  forceExpanded,
}: {
  document: Record<string, unknown>;
  index: number;
  searchQuery: string;
  forceExpanded?: boolean;
}) {
  const [localExpanded, setLocalExpanded] = React.useState(true);
  const [copied, setCopied] = React.useState(false);
  const isDarkMode = useIsDarkMode();

  // Use forceExpanded when defined, otherwise use local state
  const isExpanded =
    forceExpanded !== undefined ? forceExpanded : localExpanded;

  // Extract document ID for display
  const documentId = React.useMemo(() => {
    const id = document._id;
    if (id && typeof id === "object" && "$oid" in id) {
      return (id as { $oid: string }).$oid;
    }
    if (typeof id === "string") {
      return id;
    }
    return `doc-${index + 1}`;
  }, [document._id, index]);

  const handleCopy = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(document, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Silently fail
    }
  }, [document]);

  // Check if document matches search query
  const matchesSearch = React.useMemo(() => {
    if (!searchQuery) return true;
    const searchLower = searchQuery.toLowerCase();
    const jsonString = JSON.stringify(document).toLowerCase();
    return jsonString.includes(searchLower);
  }, [document, searchQuery]);

  if (!matchesSearch) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-muted/30 border-b border-border">
        <div className="flex items-center gap-2">
          <FileJson className="h-4 w-4 text-blue-500" />
          <span className="font-mono text-sm font-medium truncate max-w-[300px]">
            {documentId}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={handleCopy}
          >
            <Copy className="h-3.5 w-3.5 mr-1" />
            {copied ? "Copied!" : "Copy"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={() => setLocalExpanded(!isExpanded)}
          >
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* JSON Content */}
      {isExpanded && (
        <div className="overflow-x-auto [&>pre]:m-0! [&>pre]:p-4! [&>pre]:bg-transparent! [&>pre]:text-xs [&_code]:bg-transparent! [&_span]:bg-transparent!">
          <SyntaxHighlighter
            language="json"
            style={isDarkMode ? oneDark : oneLight}
            customStyle={{
              margin: 0,
              padding: "1rem",
              background: "transparent",
              fontSize: "12px",
            }}
            codeTagProps={{
              style: {
                background: "transparent",
              },
            }}
            wrapLongLines
          >
            {JSON.stringify(document, null, 2)}
          </SyntaxHighlighter>
        </div>
      )}
    </div>
  );
}

export function DocumentView({
  workspaceId,
  containerName,
}: DocumentViewProps) {
  const [data, setData] = React.useState<CollectionData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [pageIndex, setPageIndex] = React.useState(0);
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [allExpanded, setAllExpanded] = React.useState(true);

  const itemTerm = useItemTerm(true);

  const fetchData = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await invoke<CollectionData>(
        "query_collection_documents_command",
        {
          workspaceId,
          collectionName: containerName,
          limit: pageSize,
          offset: pageIndex * pageSize,
        }
      );
      setData(result);
    } catch (err) {
      setError(err as string);
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId, containerName, pageIndex, pageSize]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  const totalPages = data ? Math.ceil(data.totalCount / pageSize) : 0;

  // Filter documents by search query
  const visibleDocuments = React.useMemo(() => {
    if (!data) return [];
    if (!searchQuery) return data.documents;

    const searchLower = searchQuery.toLowerCase();
    return data.documents.filter((doc) =>
      JSON.stringify(doc).toLowerCase().includes(searchLower)
    );
  }, [data, searchQuery]);

  if (isLoading && !data) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">
            Loading {itemTerm.toLowerCase()}...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-sm font-medium text-destructive">Error: {error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar - Static */}
      <div className="shrink-0 border-b border-border bg-card px-4 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={`Search ${itemTerm.toLowerCase()}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm hover:bg-muted p-0.5"
                >
                  <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                </button>
              )}
            </div>
            {searchQuery && (
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {visibleDocuments.length} results
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setAllExpanded(!allExpanded)}
            >
              {allExpanded ? (
                <>
                  <ChevronUp className="mr-2 h-4 w-4" />
                  Collapse All
                </>
              ) : (
                <>
                  <ChevronDown className="mr-2 h-4 w-4" />
                  Expand All
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Document Cards - Scrollable */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-3">
          {visibleDocuments.length > 0 ? (
            visibleDocuments.map((doc, idx) => (
              <DocumentCard
                key={doc._id ? String(doc._id) : `doc-${idx}`}
                document={doc}
                index={pageIndex * pageSize + idx}
                searchQuery={searchQuery}
                forceExpanded={allExpanded}
              />
            ))
          ) : (
            <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-border">
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Search className="h-8 w-8 opacity-50" />
                <p className="text-sm">No {itemTerm.toLowerCase()} found</p>
                {searchQuery && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSearchQuery("")}
                    className="text-xs"
                  >
                    Clear search
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Pagination - Static */}
      <div className="shrink-0 border-t border-border bg-card px-4 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="text-xs text-muted-foreground">
            Showing{" "}
            <span className="font-medium text-foreground">
              {data?.documents.length === 0
                ? "0"
                : `${pageIndex * pageSize + 1}`}
            </span>
            {" to "}
            <span className="font-medium text-foreground">
              {Math.min((pageIndex + 1) * pageSize, data?.totalCount ?? 0)}
            </span>
            {" of "}
            <span className="font-medium text-foreground">
              {data?.totalCount ?? 0}
            </span>
            {` ${itemTerm.toLowerCase()}`}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => setPageIndex(0)}
                disabled={pageIndex === 0 || isLoading}
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                disabled={pageIndex === 0 || isLoading}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <div className="flex items-center gap-1 px-2">
                <span className="text-xs font-medium">
                  Page {pageIndex + 1} of {totalPages || 1}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() =>
                  setPageIndex((p) => Math.min(totalPages - 1, p + 1))
                }
                disabled={pageIndex >= totalPages - 1 || isLoading}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => setPageIndex(totalPages - 1)}
                disabled={pageIndex >= totalPages - 1 || isLoading}
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Per page</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPageIndex(0);
                }}
                className="h-8 rounded-md border border-input bg-background px-2 py-1 text-xs shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {[5, 10, 20, 30, 50].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
