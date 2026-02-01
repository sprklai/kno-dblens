import { invoke } from "@tauri-apps/api/core";
import { memo, useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import { useExplanationConfig } from "@/hooks/use-explanation-config";
import { useContainerTerm, useReferenceTerm } from "@/hooks/use-terminology";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Database,
  Key,
  Lightbulb,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
  Table2,
  Wifi,
  Zap,
} from "@/lib/icons";
import { getModelShortName } from "@/lib/models";
import {
  dismissToast,
  showInfo,
  showLoading,
  showSuccess,
  updateToast,
} from "@/lib/toast";
import { cn } from "@/lib/utils";
import { getVercelProvider } from "@/stores/llm";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface ContainerInsight {
  name: string;
  explanation: string | null;
  hasRelationships: boolean;
  fieldCount: number;
  hasPrimaryKey: boolean;
  isStale?: boolean;
}

interface InsightsPanelProps {
  onNavigateToSchema?: () => void;
}

export function InsightsPanel({ onNavigateToSchema }: InsightsPanelProps) {
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const connectionStatus = useWorkspaceStore((state) => state.connectionStatus);
  const refreshConnectionStatus = useWorkspaceStore(
    (state) => state.refreshConnectionStatus
  );
  const getExplanationConfig = useExplanationConfig(activeWorkspaceId ?? "");
  const schema = useSchemaStore((state) => state.schema);
  const filter = useSchemaStore((state) => state.filter);
  const selectTable = useSchemaStore((state) => state.selectTable);
  const selectCollection = useSchemaStore((state) => state.selectCollection);
  const staleFlag = useSchemaStore((state) => state.staleFlag);
  const lastSchemaSource = useSchemaStore((state) => state.lastSchemaSource);

  // Terminology hooks
  const containerTerm = useContainerTerm();
  const containerTermPlural = useContainerTerm(true);
  const referenceTermPlural = useReferenceTerm(true);

  const [insights, setInsights] = useState<ContainerInsight[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [currentContainer, setCurrentContainer] = useState<string | null>(null);
  const [lastWorkspaceId, setLastWorkspaceId] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const toastIdRef = useRef<string | number | null>(null);
  const issuesSectionRef = useRef<HTMLDivElement>(null);

  // Determine if this is a document database (MongoDB)
  const isDocumentDB = schema?.paradigm === "document";

  // Clear insights and show loading when switching workspaces
  useEffect(() => {
    if (activeWorkspaceId && activeWorkspaceId !== lastWorkspaceId) {
      setInsights([]);
      setIsLoading(true); // Show loading to prevent 0% coverage flash
      setProgress({ completed: 0, total: 0 });
      setCurrentContainer(null);
      setLastWorkspaceId(activeWorkspaceId);
    }
  }, [activeWorkspaceId, lastWorkspaceId]);

  const scrollToIssues = () => {
    issuesSectionRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadInsights = useCallback(async () => {
    if (!activeWorkspaceId || !schema) return;

    setIsLoading(true);

    try {
      const containerInsights: ContainerInsight[] = [];

      // Handle document databases (MongoDB)
      if (schema.paradigm === "document" && schema.collections) {
        for (const collection of schema.collections) {
          // Check for relationships involving this collection
          const hasRelationships =
            schema.documentRelationships?.some(
              (r) =>
                r.fromCollection === collection.name ||
                r.toCollection === collection.name
            ) ?? false;

          // Get field count from schema fields
          const fieldCount =
            schema.fields?.filter((f) => f.collectionName === collection.name)
              .length ?? 0;

          let explanation: string | null = null;
          try {
            // For MongoDB, we don't have offline cached collection explanations yet
            // Only try to get if connected
            if (connectionStatus === "connected") {
              const result = await invoke<{ explanation: string } | null>(
                "get_table_explanation_command",
                {
                  workspaceId: activeWorkspaceId,
                  tableName: collection.name, // Reuse for now, or create separate collection cache
                }
              );
              explanation = result?.explanation ?? null;
            }
          } catch {
            // Explanation not available
          }

          containerInsights.push({
            name: collection.name,
            explanation,
            hasRelationships,
            fieldCount,
            hasPrimaryKey: true, // MongoDB always has _id
            isStale: connectionStatus === "disconnected" && staleFlag,
          });
        }
      } else {
        // Handle relational databases (SQL)
        const commandName =
          connectionStatus === "disconnected"
            ? "get_cached_table_explanation_offline_command"
            : "get_table_explanation_command";

        const filteredTables = filter.selectedSchema
          ? schema.tables.filter((t) => t.schema === filter.selectedSchema)
          : schema.tables;

        for (const table of filteredTables) {
          const hasRelationships = schema.relationships.some(
            (r) => r.from_table === table.name || r.to_table === table.name
          );

          const tableColumns = schema.columns.filter(
            (c) => c.table_name === table.name
          );
          const hasPrimaryKey = tableColumns.some((c) => c.is_primary_key);

          let explanation: string | null = null;
          try {
            const result = await invoke<{ explanation: string } | null>(
              commandName,
              {
                workspaceId: activeWorkspaceId,
                tableName: table.name,
              }
            );
            explanation = result?.explanation ?? null;
            if (
              explanation === "" ||
              (explanation && explanation.trim().length === 0)
            ) {
              console.warn(
                `Empty explanation received for table: ${table.name}`
              );
              explanation = null;
            }
          } catch (error) {
            console.debug(
              `No explanation available for table: ${table.name}`,
              error
            );
          }

          containerInsights.push({
            name: table.name,
            explanation,
            hasRelationships,
            fieldCount: tableColumns.length,
            hasPrimaryKey,
            isStale: connectionStatus === "disconnected" && staleFlag,
          });
        }
      }

      setInsights(containerInsights);

      const explanationCount = containerInsights.filter(
        (i) => i.explanation
      ).length;
      console.debug(
        `Loaded ${explanationCount} of ${containerInsights.length} explanations from backend`
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    activeWorkspaceId,
    schema,
    connectionStatus,
    staleFlag,
    filter.selectedSchema,
  ]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const handleGenerateAllExplanations = async () => {
    if (!activeWorkspaceId || !schema) return;

    const containersToGenerate = insights.filter((i) => !i.explanation);
    if (containersToGenerate.length === 0) {
      showInfo(
        `All ${containerTermPlural.toLowerCase()} already have explanations`
      );
      return;
    }

    setIsGenerating(true);
    cancelRef.current = false;
    setProgress({ completed: 0, total: containersToGenerate.length });

    // Get explanation config once for all containers
    const { apiKey, model: modelId, verbosity } = await getExplanationConfig();
    const modelName = getModelShortName(modelId);
    toastIdRef.current = showLoading(
      `Generating with ${modelName}... (0/${containersToGenerate.length})`,
      { duration: Number.POSITIVE_INFINITY }
    );

    let completed = 0;

    // Determine which command to use based on database paradigm
    const commandName = isDocumentDB
      ? "explain_collection_command"
      : "explain_table_command";
    const containerKey = isDocumentDB ? "collectionName" : "tableName";

    for (const container of containersToGenerate) {
      if (cancelRef.current) {
        dismissToast(toastIdRef.current ?? undefined);
        showInfo(
          `Generation stopped. ${completed} of ${containersToGenerate.length} ${containerTermPlural.toLowerCase()} completed.`
        );
        break;
      }

      setCurrentContainer(container.name);

      try {
        const result = await invoke<{
          explanation: string;
          confidence: number;
          cached: boolean;
        }>(commandName, {
          workspaceId: activeWorkspaceId,
          [containerKey]: container.name,
          providerId: getVercelProvider(),
          modelId,
          apiKey,
          verbosity,
        });

        completed++;
        setProgress({ completed, total: containersToGenerate.length });

        if (toastIdRef.current) {
          updateToast(toastIdRef.current, {
            type: "loading",
            message: `Generating with ${modelName}... (${completed}/${containersToGenerate.length})`,
            duration: Number.POSITIVE_INFINITY,
          });
        }

        // Update with the actual explanation from the backend
        if (result.explanation && result.explanation.trim().length > 0) {
          setInsights((prev) =>
            prev.map((i) =>
              i.name === container.name
                ? { ...i, explanation: result.explanation }
                : i
            )
          );
        } else {
          console.warn(`Received empty explanation for ${container.name}`);
        }
      } catch (err) {
        console.error(
          `Failed to generate explanation for ${container.name}:`,
          err
        );
      }
    }

    if (!cancelRef.current) {
      dismissToast(toastIdRef.current ?? undefined);
      showSuccess(
        `Generated explanations for ${completed} ${containerTermPlural.toLowerCase()}`
      );
    }

    setCurrentContainer(null);
    setIsGenerating(false);
    toastIdRef.current = null;
  };

  const handleStopGeneration = () => {
    cancelRef.current = true;
  };

  const handleContainerClick = (
    containerName: string,
    navigateToSchema = false
  ) => {
    if (activeWorkspaceId) {
      // Use selectCollection for document databases, selectTable for relational
      if (isDocumentDB) {
        selectCollection(containerName, activeWorkspaceId);
      } else {
        selectTable(containerName, activeWorkspaceId);
      }
      if (navigateToSchema && onNavigateToSchema) {
        onNavigateToSchema();
      }
    }
  };

  const containersWithExplanations = insights.filter((i) => i.explanation);
  const containersWithoutExplanations = insights.filter((i) => !i.explanation);
  const containersWithoutPrimaryKey = insights.filter((i) => !i.hasPrimaryKey);
  const isolatedContainers = insights.filter((i) => !i.hasRelationships);

  // Use filtered containers count to match the insights
  const totalContainers = insights.length;
  // Count relationships
  const filteredContainerNames = new Set(insights.map((i) => i.name));
  const totalRelationships = isDocumentDB
    ? (schema?.documentRelationships?.filter(
        (r) =>
          filteredContainerNames.has(r.fromCollection) ||
          filteredContainerNames.has(r.toCollection)
      ).length ?? 0)
    : (schema?.relationships?.filter(
        (r) =>
          filteredContainerNames.has(r.from_table) ||
          filteredContainerNames.has(r.to_table)
      ).length ?? 0);

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-border px-6 py-5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-100 dark:bg-purple-900/30">
              <Sparkles
                className="h-6 w-6 text-purple-700 dark:text-purple-400"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight">
                  Database Insights
                </h1>
                {filter.selectedSchema && (
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                    {filter.selectedSchema}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {filter.selectedSchema
                  ? `Analyzing ${containerTermPlural.toLowerCase()} in "${filter.selectedSchema}" schema`
                  : "AI-generated analysis of your database structure"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isGenerating && (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleStopGeneration}
              >
                <Square className="mr-2 h-4 w-4" />
                Stop
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateAllExplanations}
              disabled={isGenerating || connectionStatus === "disconnected"}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {currentContainer
                    ? `${currentContainer} (${progress.completed}/${progress.total})`
                    : `Generating (${progress.completed}/${progress.total})`}
                </>
              ) : (
                <>
                  <Zap className="mr-2 h-4 w-4" />
                  Generate All Explanations
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Disconnected warning banner for Insights */}
      {connectionStatus === "disconnected" && (
        <div className="flex items-center gap-3 border-b border-border bg-amber-50 dark:bg-amber-950/20 px-6 py-3 text-sm">
          <Wifi className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1">
            <p className="font-medium text-amber-900 dark:text-amber-100">
              Database disconnected - Showing cached insights
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Some explanations may not reflect the current schema. Reconnect to
              see latest data or generate new explanations.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refreshConnectionStatus()}
            className="shrink-0"
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Reconnect
          </Button>
        </div>
      )}

      {/* Cache status banner when showing stale data */}
      {connectionStatus === "disconnected" && lastSchemaSource === "cache" && (
        <div className="flex items-center gap-3 border-b border-border bg-blue-50 dark:bg-blue-950/20 px-6 py-2 text-xs">
          <Clock className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
          <p className="text-blue-700 dark:text-blue-300">
            Using cached schema from {lastSchemaSource} source
          </p>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {isLoading ? (
          <LoadingState message="Analyzing database schema..." size="lg" />
        ) : (
          <div className="space-y-8">
            {/* Summary Stats */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                icon={Table2}
                label={containerTermPlural}
                value={totalContainers}
                color="blue"
              />
              <StatCard
                icon={Link2}
                label={referenceTermPlural}
                value={totalRelationships}
                color="purple"
              />
              <StatCard
                icon={Lightbulb}
                label="Explained"
                value={containersWithExplanations.length}
                total={totalContainers}
                color="emerald"
              />
              <StatCard
                icon={AlertTriangle}
                label="Issues Found"
                value={
                  containersWithoutPrimaryKey.length + isolatedContainers.length
                }
                color="amber"
                onClick={
                  containersWithoutPrimaryKey.length +
                    isolatedContainers.length >
                  0
                    ? scrollToIssues
                    : undefined
                }
              />
            </div>

            {/* Coverage Progress */}
            <div className="rounded-xl border border-border bg-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Sparkles
                    className="h-5 w-5 text-purple-700 dark:text-purple-400"
                    aria-hidden="true"
                  />
                  <h2 className="font-semibold">Explanation Coverage</h2>
                </div>
                <span className="text-sm text-muted-foreground">
                  {containersWithExplanations.length} of {totalContainers}{" "}
                  {containerTermPlural.toLowerCase()} explained
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-purple-700 transition-all duration-500"
                  style={{
                    width: `${totalContainers > 0 ? (containersWithExplanations.length / totalContainers) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            {/* Issues Section */}
            {(containersWithoutPrimaryKey.length > 0 ||
              isolatedContainers.length > 0) && (
              <div ref={issuesSectionRef} className="space-y-6">
                <div className="rounded-xl border border-amber-200 bg-card dark:border-amber-900/50">
                  <div className="border-b border-border px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/30">
                        <AlertTriangle
                          className="h-5 w-5 text-amber-700 dark:text-amber-400"
                          aria-hidden="true"
                        />
                      </div>
                      <div>
                        <h2 className="font-semibold">Issues Found</h2>
                        <p className="text-xs text-muted-foreground">
                          {containersWithoutPrimaryKey.length +
                            isolatedContainers.length}{" "}
                          potential issues detected in your schema
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="divide-y divide-border">
                    {/* Containers Without Primary Key */}
                    {containersWithoutPrimaryKey.length > 0 && (
                      <div className="p-6">
                        <div className="mb-3 flex items-center gap-2">
                          <Key
                            className="h-4 w-4 text-amber-700 dark:text-amber-400"
                            aria-hidden="true"
                          />
                          <h3 className="font-medium">
                            {containerTermPlural} Without Primary Key
                          </h3>
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                            {containersWithoutPrimaryKey.length}
                          </span>
                        </div>
                        <p className="mb-3 text-sm text-muted-foreground">
                          These {containerTermPlural.toLowerCase()} don't have a
                          primary key defined, which may affect data integrity.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {containersWithoutPrimaryKey.map((insight) => (
                            <button
                              key={insight.name}
                              className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm transition-colors hover:bg-muted"
                              type="button"
                              onClick={() =>
                                handleContainerClick(insight.name, true)
                              }
                            >
                              {insight.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Isolated Containers */}
                    {isolatedContainers.length > 0 && (
                      <div className="p-6">
                        <div className="mb-3 flex items-center gap-2">
                          <Database
                            className="h-4 w-4 text-blue-600 dark:text-blue-400"
                            aria-hidden="true"
                          />
                          <h3 className="font-medium">
                            Isolated {containerTermPlural}
                          </h3>
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                            {isolatedContainers.length}
                          </span>
                        </div>
                        <p className="mb-3 text-sm text-muted-foreground">
                          These {containerTermPlural.toLowerCase()} have no
                          relationships with other{" "}
                          {containerTermPlural.toLowerCase()}.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {isolatedContainers.map((insight) => (
                            <button
                              key={insight.name}
                              className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm transition-colors hover:bg-muted"
                              type="button"
                              onClick={() =>
                                handleContainerClick(insight.name, true)
                              }
                            >
                              {insight.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Containers with Explanations */}
            {containersWithExplanations.length > 0 && (
              <div className="rounded-xl border border-border bg-card">
                <div className="border-b border-border px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
                      <Lightbulb
                        className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    </div>
                    <div>
                      <h2 className="font-semibold">
                        {containerTermPlural} with AI Explanations
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Click a {containerTerm.toLowerCase()} to view full
                        details
                      </p>
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-border">
                  {containersWithExplanations.map((insight) => (
                    <div
                      key={insight.name}
                      className="flex w-full items-start gap-4 px-6 py-4 text-left transition-colors hover:bg-muted/50"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <Table2 className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{insight.name}</p>
                        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                          {insight.explanation &&
                          insight.explanation.trim().length > 0
                            ? insight.explanation
                            : "Explanation text is empty. Click regenerate to create a new explanation."}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="mt-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-muted"
                        title="View in Schema tab"
                        onClick={() => handleContainerClick(insight.name, true)}
                      >
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Containers without Explanations */}
            {containersWithoutExplanations.length > 0 && (
              <div className="rounded-xl border border-border bg-card">
                <div className="border-b border-border px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                        <Table2 className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div>
                        <h2 className="font-semibold">
                          {containerTermPlural} Awaiting Explanation
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          {containersWithoutExplanations.length}{" "}
                          {containerTermPlural.toLowerCase()} need AI analysis
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isGenerating && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={handleStopGeneration}
                        >
                          <Square className="mr-2 h-4 w-4" />
                          Stop
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleGenerateAllExplanations}
                        disabled={isGenerating}
                      >
                        {isGenerating ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="mr-2 h-4 w-4" />
                        )}
                        {isGenerating ? "Generating..." : "Generate"}
                      </Button>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 p-6">
                  {containersWithoutExplanations.map((insight) => (
                    <button
                      key={insight.name}
                      className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm transition-colors hover:bg-muted"
                      type="button"
                      onClick={() => handleContainerClick(insight.name)}
                    >
                      {insight.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(InsightsPanel);

interface StatCardProps {
  icon: React.ElementType;
  label: string;
  value: number;
  total?: number;
  color: "blue" | "purple" | "emerald" | "amber";
  onClick?: () => void;
}

const StatCard = memo(function StatCard({
  icon: Icon,
  label,
  value,
  total,
  color,
  onClick,
}: StatCardProps) {
  const colorClasses = {
    blue: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    purple:
      "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
    emerald:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
    amber:
      "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  };

  const CardWrapper = onClick ? "button" : "div";

  return (
    <CardWrapper
      className={cn(
        "rounded-xl border border-border bg-card p-4 text-left",
        onClick && "cursor-pointer transition-colors hover:bg-muted/50"
      )}
      onClick={onClick}
      type={onClick ? "button" : undefined}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg",
            colorClasses[color]
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-2xl font-bold">
            {value}
            {total !== undefined && (
              <span className="text-sm font-normal text-muted-foreground">
                /{total}
              </span>
            )}
          </p>
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
      </div>
    </CardWrapper>
  );
});
