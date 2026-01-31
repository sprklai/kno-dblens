import type { Components } from "react-markdown";

import {
  BarChart3,
  Columns,
  Database,
  Info,
  Link2,
  Loader2,
  Network,
  RefreshCw,
  Sparkles,
} from "@/lib/icons";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";

import { ColumnList } from "@/components/ColumnList";
import { DocumentView } from "@/components/DocumentView";
import { IndexList } from "@/components/IndexList";
import { RelationshipList } from "@/components/RelationshipList";
import { TableDataView } from "@/components/TableDataView";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { HoverCard, HoverCardContent } from "@/components/ui/hover-card";
import { LoadingState } from "@/components/ui/loading-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useAttributeTerm,
  useContainerTerm,
  useItemCountLabel,
  useParadigm,
  useReferenceTerm,
  useTerminology,
} from "@/hooks/use-terminology";
import { useExplanationStore } from "@/stores/explanationStore";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

// Custom markdown components for styled rendering
const markdownComponents: Components = {
  code: ({ children, className }) => {
    const isInline = !className;
    if (isInline) {
      return (
        <code className="rounded-md bg-cyan-100 px-1.5 py-0.5 font-mono text-sm font-semibold text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-400">
          {children}
        </code>
      );
    }
    return <code className={className}>{children}</code>;
  },
  strong: ({ children }) => (
    <strong className="font-semibold text-amber-700 dark:text-amber-400">
      {children}
    </strong>
  ),
  p: ({ children }) => (
    <p className="mb-4 leading-relaxed text-foreground/90">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="mb-4 ml-1 list-none space-y-2">{children}</ul>
  ),
  li: ({ children }) => (
    <li className="flex items-start gap-2 text-foreground/90">
      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
      <span>{children}</span>
    </li>
  ),
  h1: ({ children }) => (
    <h1 className="mb-4 text-lg font-bold text-foreground">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-3 mt-6 text-base font-bold text-foreground">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-4 text-sm font-bold text-foreground">{children}</h3>
  ),
};

export function TableDetailPanel() {
  const { selectedTableDetails, isLoading, selectTable } = useSchemaStore();
  const { activeWorkspaceId } = useWorkspaceStore();
  const {
    tableExplanations,
    explainTable,
    isLoading: isExplaining,
    error: explanationError,
    clearError,
  } = useExplanationStore();
  const [showHelpDialog, setShowHelpDialog] = useState(false);

  // Terminology hooks
  const terminology = useTerminology();
  const containerTerm = useContainerTerm();
  const attributeTermPlural = useAttributeTerm(true);
  const referenceTermPlural = useReferenceTerm(true);
  const itemCountLabel = useItemCountLabel();
  const paradigm = useParadigm();

  // Auto-fetch explanation when table is selected
  useEffect(() => {
    if (!activeWorkspaceId || !selectedTableDetails) return;

    const tableName = selectedTableDetails.table.name;
    const cachedExplanation = tableExplanations.get(tableName);

    // Fetch explanation if not cached
    if (!cachedExplanation) {
      explainTable(activeWorkspaceId, tableName).catch(() => {
        // Error is handled in the store
      });
    }
  }, [
    activeWorkspaceId,
    selectedTableDetails,
    tableExplanations,
    explainTable,
  ]);

  const handleRefreshExplanation = async () => {
    if (!activeWorkspaceId || !selectedTableDetails) return;
    clearError();
    // Force re-fetch by clearing cache first
    const tableName = selectedTableDetails.table.name;
    tableExplanations.delete(tableName);
    await explainTable(activeWorkspaceId, tableName);
  };

  // Get the current explanation from cache
  const currentExplanation = selectedTableDetails
    ? tableExplanations.get(selectedTableDetails.table.name)
    : null;

  if (isLoading) {
    return <LoadingState message="Loading table details..." />;
  }

  if (!selectedTableDetails) {
    return (
      <EmptyState
        icon={Network}
        title={`Select a ${containerTerm.toLowerCase()} from the schema tree`}
        description={`Choose a ${containerTerm.toLowerCase()} to view its ${attributeTermPlural.toLowerCase()}, relationships, and AI explanation`}
      />
    );
  }

  const {
    table,
    columns,
    indexes,
    outgoing_relationships,
    incoming_relationships,
    stats,
  } = selectedTableDetails;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-border p-4">
        <div>
          <h2 className="text-lg font-semibold">{table.name}</h2>
          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              {table.table_type === "Table" ? containerTerm : table.table_type}
            </span>
            {stats && (
              <>
                <span>•</span>
                <span>{stats.row_count.toLocaleString()} rows</span>
              </>
            )}
            {stats?.size_bytes && (
              <>
                <span>•</span>
                <span>{(stats.size_bytes / 1024).toFixed(2)} KB</span>
              </>
            )}
          </div>
          {table.comment && (
            <p className="mt-2 text-sm text-muted-foreground">
              {table.comment}
            </p>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        <Tabs className="flex h-full flex-col" defaultValue="explanation">
          <div className="border-b border-border px-4">
            <TabsList>
              <TabsTrigger value="explanation">
                <Sparkles className="mr-2 h-4 w-4" />
                Explanation
                <HoverCard
                  content={
                    <HoverCardContent>
                      <p className="mb-2 text-sm font-semibold">
                        AI-Generated Explanation
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Understand the {containerTerm.toLowerCase()}'s purpose,
                        structure, and key observations using AI analysis.
                      </p>
                    </HoverCardContent>
                  }
                >
                  <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                </HoverCard>
              </TabsTrigger>
              <TabsTrigger value="columns">
                <Columns className="mr-2 h-4 w-4" />
                {attributeTermPlural} ({columns.length})
                <HoverCard
                  content={
                    <HoverCardContent>
                      <p className="mb-2 text-sm font-semibold">
                        {attributeTermPlural}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        View {attributeTermPlural.toLowerCase()} definitions,
                        data types, constraints, and indexes for this{" "}
                        {containerTerm.toLowerCase()}.
                      </p>
                    </HoverCardContent>
                  }
                >
                  <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                </HoverCard>
              </TabsTrigger>
              <TabsTrigger value="relationships">
                <Link2 className="mr-2 h-4 w-4" />
                {referenceTermPlural} (
                {outgoing_relationships.length + incoming_relationships.length})
                <HoverCard
                  content={
                    <HoverCardContent>
                      <p className="mb-2 text-sm font-semibold">
                        {referenceTermPlural}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Explore {referenceTermPlural.toLowerCase()} between this{" "}
                        {containerTerm.toLowerCase()} and others.
                      </p>
                    </HoverCardContent>
                  }
                >
                  <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                </HoverCard>
              </TabsTrigger>
              <TabsTrigger value="data">
                <Database className="mr-2 h-4 w-4" />
                Data
                <HoverCard
                  content={
                    <HoverCardContent>
                      <p className="mb-2 text-sm font-semibold">
                        {containerTerm} Data
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Browse actual {containerTerm.toLowerCase()} data with
                        pagination (50 {terminology.item.plural.toLowerCase()}{" "}
                        per page).
                      </p>
                    </HoverCardContent>
                  }
                >
                  <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                </HoverCard>
              </TabsTrigger>
              <TabsTrigger value="stats">
                <BarChart3 className="mr-2 h-4 w-4" />
                Statistics
                <HoverCard
                  content={
                    <HoverCardContent>
                      <p className="mb-2 text-sm font-semibold">Statistics</p>
                      <p className="text-xs text-muted-foreground">
                        View {containerTerm.toLowerCase()} metrics including{" "}
                        {itemCountLabel.toLowerCase()}, size, indexes, and{" "}
                        {referenceTermPlural.toLowerCase()}.
                      </p>
                    </HoverCardContent>
                  }
                >
                  <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                </HoverCard>
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto">
            {/* Explanation Tab */}
            <TabsContent className="p-4" value="explanation">
              <div className="space-y-4">
                {/* Loading state */}
                {isExplaining && !currentExplanation && (
                  <LoadingState
                    message="Generating AI explanation..."
                    size="lg"
                  />
                )}

                {/* Error state */}
                {explanationError && !currentExplanation && (
                  <ErrorState
                    title="Explanation Failed"
                    message={explanationError}
                    onRetry={handleRefreshExplanation}
                    retryLabel="Retry"
                  />
                )}

                {/* Explanation content */}
                {currentExplanation && (
                  <div className="space-y-6">
                    {/* Header bar */}
                    <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Sparkles className="h-5 w-5 text-purple-500" />
                        <span className="text-sm font-medium text-foreground">
                          AI Analysis
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                          {Math.round(currentExplanation.confidence * 100)}%
                          confidence
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <HoverCard
                          content={
                            <HoverCardContent>
                              <p className="mb-2 text-sm font-semibold">
                                About AI Explanations
                              </p>
                              <p className="mb-1 text-xs text-muted-foreground">
                                <strong>Purpose:</strong> What this table stores
                              </p>
                              <p className="mb-1 text-xs text-muted-foreground">
                                <strong>Structure:</strong> How columns work
                                together
                              </p>
                              <p className="mb-1 text-xs text-muted-foreground">
                                <strong>Confidence:</strong> Analysis certainty
                                score
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Click for more details.
                              </p>
                            </HoverCardContent>
                          }
                        >
                          <Dialog
                            open={showHelpDialog}
                            onOpenChange={setShowHelpDialog}
                          >
                            <DialogTrigger asChild>
                              <Button
                                className="h-8 w-8"
                                size="icon"
                                variant="ghost"
                                aria-label="Show help about AI explanations"
                              >
                                <Info
                                  className="h-4 w-4 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-md">
                              <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                  <Sparkles
                                    className="h-5 w-5 text-purple-700"
                                    aria-hidden="true"
                                  />
                                  About AI Explanations
                                </DialogTitle>
                                <DialogDescription>
                                  Understanding how AI-generated explanations
                                  work
                                </DialogDescription>
                              </DialogHeader>
                              <div className="mt-4 space-y-4 text-sm text-muted-foreground">
                                <p>
                                  This explanation is generated using AI to help
                                  you understand:
                                </p>
                                <ul className="ml-1 space-y-2">
                                  <li className="flex items-start gap-2">
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
                                    <span>
                                      <strong className="text-foreground">
                                        Purpose
                                      </strong>
                                      : What this table is designed to store
                                    </span>
                                  </li>
                                  <li className="flex items-start gap-2">
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
                                    <span>
                                      <strong className="text-foreground">
                                        Structure
                                      </strong>
                                      : How the columns work together
                                    </span>
                                  </li>
                                  <li className="flex items-start gap-2">
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
                                    <span>
                                      <strong className="text-foreground">
                                        Key Observations
                                      </strong>
                                      : Important patterns and constraints
                                    </span>
                                  </li>
                                  <li className="flex items-start gap-2">
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
                                    <span>
                                      <strong className="text-foreground">
                                        Confidence
                                      </strong>
                                      : How certain the AI is about the analysis
                                    </span>
                                  </li>
                                </ul>
                                <div className="rounded-md bg-muted/50 p-3">
                                  <p className="text-xs">
                                    <strong className="text-foreground">
                                      Note:
                                    </strong>{" "}
                                    AI explanations are cached for performance.
                                    The analysis is based on column names,
                                    types, constraints, relationships, and
                                    common database patterns.
                                  </p>
                                </div>
                              </div>
                            </DialogContent>
                          </Dialog>
                        </HoverCard>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleRefreshExplanation}
                          disabled={isExplaining}
                        >
                          {isExplaining ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="mr-2 h-4 w-4" />
                          )}
                          Refresh
                        </Button>
                      </div>
                    </div>

                    {/* Explanation content */}
                    <div className="rounded-lg border border-border bg-card p-8">
                      <ReactMarkdown components={markdownComponents}>
                        {currentExplanation.explanation}
                      </ReactMarkdown>
                    </div>

                    {/* Indexes Section */}
                    {indexes.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <BarChart3 className="h-4 w-4 text-amber-500" />
                          Indexes ({indexes.length})
                        </h3>
                        <IndexList indexes={indexes} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </TabsContent>

            {/* Columns Tab */}
            <TabsContent className="p-4" value="columns">
              <div className="space-y-6">
                <div>
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Columns className="h-4 w-4 text-cyan-800" />
                    {attributeTermPlural} ({columns.length})
                    <HoverCard
                      content={
                        <HoverCardContent>
                          <p className="mb-2 text-sm font-semibold">
                            About {attributeTermPlural}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            View {attributeTermPlural.toLowerCase()}{" "}
                            definitions, data types, constraints, and indexes
                            for this {containerTerm.toLowerCase()}.
                          </p>
                        </HoverCardContent>
                      }
                    >
                      <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                    </HoverCard>
                  </h3>
                  <ColumnList columns={columns} />
                </div>
                {indexes.length > 0 && (
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                      <BarChart3 className="h-4 w-4 text-amber-500" />
                      Indexes ({indexes.length})
                    </h3>
                    <IndexList indexes={indexes} />
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent className="p-4" value="relationships">
              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Link2 className="h-4 w-4 text-purple-500" />
                  {referenceTermPlural} (
                  {outgoing_relationships.length +
                    incoming_relationships.length}
                  )
                  <HoverCard
                    content={
                      <HoverCardContent>
                        <p className="mb-2 text-sm font-semibold">
                          About {referenceTermPlural}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Explore {referenceTermPlural.toLowerCase()} between
                          this {containerTerm.toLowerCase()} and others.
                        </p>
                      </HoverCardContent>
                    }
                  >
                    <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                  </HoverCard>
                </h3>
                <RelationshipList
                  incomingRelationships={incoming_relationships}
                  outgoingRelationships={outgoing_relationships}
                  onNavigateToTable={(tableName) =>
                    activeWorkspaceId &&
                    selectTable(tableName, activeWorkspaceId)
                  }
                />
              </div>
            </TabsContent>

            <TabsContent className="p-4" value="data">
              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Database className="h-4 w-4 text-blue-500" />
                  {containerTerm} Data
                  <HoverCard
                    content={
                      <HoverCardContent>
                        <p className="mb-2 text-sm font-semibold">
                          About {containerTerm} Data
                        </p>
                        <p className="text-xs text-muted-foreground">
                          View and explore the actual data stored in this{" "}
                          {containerTerm.toLowerCase()}. The data is displayed
                          in a paginated format, showing 50{" "}
                          {terminology.item.plural.toLowerCase()} per page.
                        </p>
                      </HoverCardContent>
                    }
                  >
                    <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                  </HoverCard>
                </h3>
                {activeWorkspaceId &&
                  (paradigm === "document" ? (
                    <DocumentView
                      workspaceId={activeWorkspaceId}
                      containerName={table.name}
                    />
                  ) : (
                    <TableDataView
                      workspaceId={activeWorkspaceId}
                      tableName={table.name}
                    />
                  ))}
              </div>
            </TabsContent>

            <TabsContent className="p-4" value="stats">
              <div className="space-y-6">
                <div className="rounded-lg border border-border bg-card p-5">
                  <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
                    <BarChart3 className="h-4 w-4 text-purple-500" />
                    {containerTerm} Statistics
                    <HoverCard
                      content={
                        <HoverCardContent>
                          <p className="mb-2 text-sm font-semibold">
                            About Statistics
                          </p>
                          <p className="text-xs text-muted-foreground">
                            View {containerTerm.toLowerCase()} metrics including{" "}
                            {itemCountLabel.toLowerCase()}, size, indexes, and{" "}
                            {referenceTermPlural.toLowerCase()}.
                          </p>
                        </HoverCardContent>
                      }
                    >
                      <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                    </HoverCard>
                  </h3>
                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        {itemCountLabel}
                      </dt>
                      <dd className="rounded-md bg-emerald-100 px-2.5 py-1 font-mono font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                        {stats?.row_count.toLocaleString() || "N/A"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Size
                      </dt>
                      <dd className="rounded-md bg-blue-100 px-2.5 py-1 font-mono font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                        {stats?.size_bytes
                          ? `${(stats.size_bytes / 1024).toFixed(2)} KB`
                          : "N/A"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Last Modified
                      </dt>
                      <dd className="rounded-md bg-orange-100 px-2.5 py-1 font-mono font-semibold text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">
                        {stats?.last_modified || "N/A"}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-lg border border-border bg-card p-5">
                  <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Columns className="h-4 w-4 text-cyan-800" />
                    Schema Information
                  </h3>
                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        {attributeTermPlural}
                      </dt>
                      <dd className="rounded-md bg-cyan-100 px-2.5 py-1 font-mono font-semibold text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400">
                        {columns.length}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Indexes
                      </dt>
                      <dd className="rounded-md bg-amber-100 px-2.5 py-1 font-mono font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                        {indexes.length}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        {referenceTermPlural}
                      </dt>
                      <dd className="rounded-md bg-purple-100 px-2.5 py-1 font-mono font-semibold text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                        {outgoing_relationships.length +
                          incoming_relationships.length}
                      </dd>
                    </div>
                  </dl>
                </div>

                {indexes.length > 0 && (
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                      <BarChart3 className="h-4 w-4 text-amber-500" />
                      Indexes ({indexes.length})
                    </h3>
                    <IndexList indexes={indexes} />
                  </div>
                )}
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
}
