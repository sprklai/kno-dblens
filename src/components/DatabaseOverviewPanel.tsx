import type { Components } from "react-markdown";

import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import {
  useContainerTerm,
  useParadigm,
  useReferenceTerm,
} from "@/hooks/use-terminology";
import {
  Database,
  getDatabaseIcon,
  Loader2,
  RefreshCw,
  Sparkles,
  Table2,
} from "@/lib/icons";
import { KeychainStorage } from "@/lib/keychain-storage";
import { getVercelProvider } from "@/stores/llm";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { DatabaseType } from "@/types/database-registry";

interface DatabaseOverview {
  overview: string;
  from_cache: boolean;
  confidence: number;
}

interface CachedDatabaseOverview {
  overview: string;
  confidence: number | null;
}

const markdownComponents: Components = {
  code: ({ children, className }) => {
    const isInline = !className;
    if (isInline) {
      return (
        <code className="type-code rounded-md px-1.5 py-0.5 font-mono text-sm font-semibold">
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
    <p className="mb-4 text-base leading-relaxed text-foreground/90">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="mb-4 ml-1 list-none space-y-3">{children}</ul>
  ),
  li: ({ children }) => (
    <li className="flex items-start gap-3 text-foreground/90">
      <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-purple-700" />
      <span className="text-base leading-relaxed">{children}</span>
    </li>
  ),
  h1: ({ children }) => (
    <h1 className="mb-4 text-xl font-bold text-foreground">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-3 mt-6 text-lg font-bold text-foreground">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-4 text-base font-bold text-foreground">
      {children}
    </h3>
  ),
};

function getConfidenceBadge(confidence: number | null) {
  if (
    confidence === null ||
    confidence === undefined ||
    Number.isNaN(confidence)
  ) {
    return { label: null, variant: "secondary" as const };
  }
  const percentage = Math.round(confidence * 100);
  if (confidence >= 0.8) {
    return {
      label: `Confidence: High (${percentage}%)`,
      variant: "success" as const,
    };
  }
  if (confidence >= 0.5) {
    return {
      label: `Confidence: Medium (${percentage}%)`,
      variant: "warning" as const,
    };
  }
  return {
    label: `Confidence: Low (${percentage}%)`,
    variant: "destructive" as const,
  };
}

export function DatabaseOverviewPanel() {
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const schema = useSchemaStore((state) => state.schema);

  // Terminology hooks
  const containerTermPlural = useContainerTerm(true);
  const referenceTermPlural = useReferenceTerm(true);
  const paradigm = useParadigm();

  const [overview, setOverview] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastWorkspaceId, setLastWorkspaceId] = useState<string | null>(null);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  // Clear state when switching workspaces to prevent stale data
  useEffect(() => {
    if (activeWorkspaceId && activeWorkspaceId !== lastWorkspaceId) {
      setOverview(null);
      setConfidence(null);
      setError(null);
      setLastWorkspaceId(activeWorkspaceId);
    }
  }, [activeWorkspaceId, lastWorkspaceId]);

  const loadOverview = useCallback(async () => {
    if (!activeWorkspaceId) return;

    setIsLoading(true);
    setError(null);

    try {
      // First try to get cached overview (returns object with overview and confidence)
      const cached = await invoke<CachedDatabaseOverview | null>(
        "get_database_overview_command",
        {
          workspaceId: activeWorkspaceId,
        }
      );

      if (cached) {
        setOverview(cached.overview);
        setConfidence(cached.confidence); // Now includes confidence from KnowledgeStore
        setIsLoading(false);
        return;
      }

      // Get API key from Keychain
      const apiKey = await KeychainStorage.getApiKey(getVercelProvider());

      // Generate new overview
      const result = await invoke<DatabaseOverview>(
        "generate_database_overview_command",
        {
          workspaceId: activeWorkspaceId,
          apiKey,
        }
      );

      setOverview(result.overview);
      setConfidence(result.confidence);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleRefresh = async () => {
    if (!activeWorkspaceId) return;

    setIsLoading(true);
    setError(null);

    try {
      // Get API key from Keychain
      const apiKey = await KeychainStorage.getApiKey(getVercelProvider());

      const result = await invoke<DatabaseOverview>(
        "generate_database_overview_command",
        {
          workspaceId: activeWorkspaceId,
          apiKey,
        }
      );
      setOverview(result.overview);
      setConfidence(result.confidence);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  };

  const tableCount =
    schema?.tables.filter((t) => t.table_type === "Table").length ?? 0;
  const viewCount =
    schema?.tables.filter((t) => t.table_type === "View").length ?? 0;

  // Get database-type-specific icon
  const dbType = (activeWorkspace?.database_type ?? "SQLite") as DatabaseType;
  const DbIcon = getDatabaseIcon(dbType);

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-border px-6 py-5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
              <DbIcon className="h-6 w-6 text-primary" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">
                {activeWorkspace?.name || "Database"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Database Overview
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isLoading}
          >
            {isLoading ? (
              <Loader2
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            Regenerate
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {/* Quick Stats */}
        <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/30">
                <Table2
                  className="h-5 w-5 text-blue-700 dark:text-blue-400"
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="text-2xl font-bold">{tableCount}</p>
                <p className="text-sm text-muted-foreground">
                  {containerTermPlural}
                </p>
              </div>
            </div>
          </div>
          {/* Views are a relational database concept - hide for document databases */}
          {paradigm !== "document" && (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/30">
                  <Database
                    className="h-5 w-5 text-purple-700 dark:text-purple-400"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <p className="text-2xl font-bold">{viewCount}</p>
                  <p className="text-sm text-muted-foreground">Views</p>
                </div>
              </div>
            </div>
          )}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
                <Sparkles
                  className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="text-2xl font-bold">
                  {paradigm === "document"
                    ? (schema?.documentRelationships?.length ?? 0)
                    : (schema?.relationships?.length ?? 0)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {referenceTermPlural}
                </p>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/30">
                <DbIcon
                  className="h-5 w-5 text-amber-700 dark:text-amber-400"
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="text-2xl font-bold">
                  {activeWorkspace?.database_type || "SQLite"}
                </p>
                <p className="text-sm text-muted-foreground">Type</p>
              </div>
            </div>
          </div>
        </div>

        {/* AI Overview */}
        <div className="rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/30">
                <Sparkles
                  className="h-5 w-5 text-purple-700 dark:text-purple-400"
                  aria-hidden="true"
                />
              </div>
              <div>
                <h2 className="font-semibold">AI-Generated Overview</h2>
                <p className="text-xs text-muted-foreground">
                  Understanding your database structure
                </p>
              </div>
            </div>
            {getConfidenceBadge(confidence).label && (
              <Badge
                className="text-xs"
                variant={getConfidenceBadge(confidence).variant}
              >
                {getConfidenceBadge(confidence).label}
              </Badge>
            )}
          </div>

          <div className="p-6">
            {isLoading && !overview && (
              <LoadingState message="Analyzing your database structure..." />
            )}

            {error && !overview && (
              <ErrorState
                title="Failed to Generate Overview"
                message={error}
                onRetry={handleRefresh}
                retryLabel="Try Again"
              />
            )}

            {overview && (
              <div className="prose-base">
                <ReactMarkdown components={markdownComponents}>
                  {overview}
                </ReactMarkdown>
              </div>
            )}

            {!isLoading && !error && !overview && (
              <EmptyState
                icon={Database}
                title="No overview available yet"
                description="Generate an AI-powered overview of your database structure"
                action={{
                  label: "Generate Overview",
                  onClick: handleRefresh,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
