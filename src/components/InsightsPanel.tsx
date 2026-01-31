import { invoke } from "@tauri-apps/api/core";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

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
import { cn } from "@/lib/utils";
import { getVercelProvider } from "@/stores/llm";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface TableInsight {
  tableName: string;
  explanation: string | null;
  hasRelationships: boolean;
  columnCount: number;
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
  const staleFlag = useSchemaStore((state) => state.staleFlag);
  const lastSchemaSource = useSchemaStore((state) => state.lastSchemaSource);

  // Terminology hooks
  const containerTerm = useContainerTerm();
  const containerTermPlural = useContainerTerm(true);
  const referenceTermPlural = useReferenceTerm(true);

  const [insights, setInsights] = useState<TableInsight[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [currentTable, setCurrentTable] = useState<string | null>(null);
  const [lastWorkspaceId, setLastWorkspaceId] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const toastIdRef = useRef<string | number | null>(null);
  const issuesSectionRef = useRef<HTMLDivElement>(null);

  // Clear insights and show loading when switching workspaces
  useEffect(() => {
    if (activeWorkspaceId && activeWorkspaceId !== lastWorkspaceId) {
      setInsights([]);
      setIsLoading(true); // Show loading to prevent 0% coverage flash
      setProgress({ completed: 0, total: 0 });
      setCurrentTable(null);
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
      const tableInsights: TableInsight[] = [];

      // Use offline command when disconnected, otherwise use normal command
      const commandName =
        connectionStatus === "disconnected"
          ? "get_cached_table_explanation_offline_command"
          : "get_table_explanation_command";

      // Filter tables by selected schema (e.g., only "public" schema for Supabase)
      // This is configurable via the schema filter dropdown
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
          // Debug: log if explanation exists but is empty
          if (
            explanation === "" ||
            (explanation && explanation.trim().length === 0)
          ) {
            console.warn(`Empty explanation received for table: ${table.name}`);
            explanation = null;
          }
        } catch (error) {
          // Explanation not available - log for debugging
          console.debug(
            `No explanation available for table: ${table.name}`,
            error
          );
        }

        tableInsights.push({
          tableName: table.name,
          explanation,
          hasRelationships,
          columnCount: tableColumns.length,
          hasPrimaryKey,
          isStale: connectionStatus === "disconnected" && staleFlag,
        });
      }

      setInsights(tableInsights);

      // Debug: log summary of loaded explanations
      const explanationCount = tableInsights.filter(
        (i) => i.explanation
      ).length;
      console.debug(
        `Loaded ${explanationCount} of ${tableInsights.length} table explanations from backend (schema: ${filter.selectedSchema || "all"})`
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

    const tablesToGenerate = insights.filter((i) => !i.explanation);
    if (tablesToGenerate.length === 0) {
      toast.info(
        `All ${containerTermPlural.toLowerCase()} already have explanations`
      );
      return;
    }

    setIsGenerating(true);
    cancelRef.current = false;
    setProgress({ completed: 0, total: tablesToGenerate.length });

    // Get explanation config once for all tables
    const { apiKey, model: modelId, verbosity } = await getExplanationConfig();
    const modelName = getModelShortName(modelId);
    toastIdRef.current = toast.loading(
      `Generating with ${modelName}... (0/${tablesToGenerate.length})`,
      { duration: Number.POSITIVE_INFINITY }
    );

    let completed = 0;

    for (const table of tablesToGenerate) {
      if (cancelRef.current) {
        toast.dismiss(toastIdRef.current);
        toast.info(
          `Generation stopped. ${completed} of ${tablesToGenerate.length} ${containerTermPlural.toLowerCase()} completed.`
        );
        break;
      }

      setCurrentTable(table.tableName);

      try {
        const result = await invoke<{
          table_name: string;
          explanation: string;
          evidence: string[];
          confidence: number;
          cached: boolean;
        }>("explain_table_command", {
          workspaceId: activeWorkspaceId,
          tableName: table.tableName,
          providerId: getVercelProvider(),
          modelId,
          apiKey,
          verbosity,
        });

        completed++;
        setProgress({ completed, total: tablesToGenerate.length });

        if (toastIdRef.current) {
          toast.loading(
            `Generating with ${modelName}... (${completed}/${tablesToGenerate.length})`,
            { id: toastIdRef.current, duration: Number.POSITIVE_INFINITY }
          );
        }

        // Update with the actual explanation from the backend
        // Validate explanation is non-empty before updating
        if (result.explanation && result.explanation.trim().length > 0) {
          setInsights((prev) =>
            prev.map((i) =>
              i.tableName === table.tableName
                ? { ...i, explanation: result.explanation }
                : i
            )
          );
        } else {
          console.warn(`Received empty explanation for ${table.tableName}`);
        }
      } catch (err) {
        console.error(
          `Failed to generate explanation for ${table.tableName}:`,
          err
        );
      }
    }

    if (!cancelRef.current) {
      toast.dismiss(toastIdRef.current);
      toast.success(
        `Generated explanations for ${completed} ${containerTermPlural.toLowerCase()}`
      );
    }

    setCurrentTable(null);
    setIsGenerating(false);
    toastIdRef.current = null;

    // Don't re-query backend - local state is already updated from responses
    // This avoids race conditions with SQLite transaction commits
  };

  const handleStopGeneration = () => {
    cancelRef.current = true;
  };

  const handleTableClick = (tableName: string, navigateToSchema = false) => {
    if (activeWorkspaceId) {
      selectTable(tableName, activeWorkspaceId);
      if (navigateToSchema && onNavigateToSchema) {
        onNavigateToSchema();
      }
    }
  };

  const tablesWithExplanations = insights.filter((i) => i.explanation);
  const tablesWithoutExplanations = insights.filter((i) => !i.explanation);
  const tablesWithoutPrimaryKey = insights.filter((i) => !i.hasPrimaryKey);
  const isolatedTables = insights.filter((i) => !i.hasRelationships);

  // Use filtered tables count to match the insights (respects schema filter)
  const totalTables = insights.length;
  // Count relationships that involve tables in the current schema filter
  const filteredTableNames = new Set(insights.map((i) => i.tableName));
  const totalRelationships =
    schema?.relationships?.filter(
      (r) =>
        filteredTableNames.has(r.from_table) ||
        filteredTableNames.has(r.to_table)
    ).length ?? 0;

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
                  {currentTable
                    ? `${currentTable} (${progress.completed}/${progress.total})`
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
                value={totalTables}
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
                value={tablesWithExplanations.length}
                total={totalTables}
                color="emerald"
              />
              <StatCard
                icon={AlertTriangle}
                label="Issues Found"
                value={tablesWithoutPrimaryKey.length + isolatedTables.length}
                color="amber"
                onClick={
                  tablesWithoutPrimaryKey.length + isolatedTables.length > 0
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
                  {tablesWithExplanations.length} of {totalTables}{" "}
                  {containerTermPlural.toLowerCase()} explained
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-purple-700 transition-all duration-500"
                  style={{
                    width: `${totalTables > 0 ? (tablesWithExplanations.length / totalTables) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            {/* Issues Section */}
            {(tablesWithoutPrimaryKey.length > 0 ||
              isolatedTables.length > 0) && (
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
                          {tablesWithoutPrimaryKey.length +
                            isolatedTables.length}{" "}
                          potential issues detected in your schema
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="divide-y divide-border">
                    {/* Tables Without Primary Key */}
                    {tablesWithoutPrimaryKey.length > 0 && (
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
                            {tablesWithoutPrimaryKey.length}
                          </span>
                        </div>
                        <p className="mb-3 text-sm text-muted-foreground">
                          These {containerTermPlural.toLowerCase()} don't have a
                          primary key defined, which may affect data integrity.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {tablesWithoutPrimaryKey.map((insight) => (
                            <button
                              key={insight.tableName}
                              className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm transition-colors hover:bg-muted"
                              type="button"
                              onClick={() =>
                                handleTableClick(insight.tableName, true)
                              }
                            >
                              {insight.tableName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Isolated Tables */}
                    {isolatedTables.length > 0 && (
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
                            {isolatedTables.length}
                          </span>
                        </div>
                        <p className="mb-3 text-sm text-muted-foreground">
                          These {containerTermPlural.toLowerCase()} have no
                          relationships with other{" "}
                          {containerTermPlural.toLowerCase()}.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {isolatedTables.map((insight) => (
                            <button
                              key={insight.tableName}
                              className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm transition-colors hover:bg-muted"
                              type="button"
                              onClick={() =>
                                handleTableClick(insight.tableName, true)
                              }
                            >
                              {insight.tableName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tables with Explanations */}
            {tablesWithExplanations.length > 0 && (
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
                  {tablesWithExplanations.map((insight) => (
                    <div
                      key={insight.tableName}
                      className="flex w-full items-start gap-4 px-6 py-4 text-left transition-colors hover:bg-muted/50"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <Table2 className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{insight.tableName}</p>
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
                        onClick={() =>
                          handleTableClick(insight.tableName, true)
                        }
                      >
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tables without Explanations */}
            {tablesWithoutExplanations.length > 0 && (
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
                          {tablesWithoutExplanations.length}{" "}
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
                  {tablesWithoutExplanations.map((insight) => (
                    <button
                      key={insight.tableName}
                      className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm transition-colors hover:bg-muted"
                      type="button"
                      onClick={() => handleTableClick(insight.tableName)}
                    >
                      {insight.tableName}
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
