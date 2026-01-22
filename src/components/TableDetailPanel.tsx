import { BarChart3, Columns, Link2, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import ReactMarkdown from "react-markdown";

import { ColumnList } from "@/components/ColumnList";
import { RelationshipList } from "@/components/RelationshipList";
import { ContextualHelpPanel } from "@/components/ContextualHelpPanel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { HELP_CONTENT } from "@/lib/help-content";

export function TableDetailPanel() {
  const { selectedTableDetails, isLoading, selectTable } = useSchemaStore();
  const { activeWorkspaceId } = useWorkspaceStore();
  const [isExplaining, setIsExplaining] = useState(false);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [explanationError, setExplanationError] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);

  const handleExplainTable = async () => {
    if (!activeWorkspaceId || !selectedTableDetails) return;

    setIsExplaining(true);
    setExplanationError(null);
    setShowExplanation(true);

    try {
      const result = await invoke<{
        table_name: string;
        explanation: string;
        confidence: number;
        cached: boolean;
      }>("explain_table_command", {
        workspaceId: activeWorkspaceId,
        tableName: selectedTableDetails.table.name,
      });

      setExplanation(result.explanation);
    } catch (error) {
      console.error("Failed to explain table:", error);
      setExplanationError(
        error instanceof Error ? error.message : "Failed to generate explanation"
      );
    } finally {
      setIsExplaining(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!selectedTableDetails) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Select a table from the schema tree to view details
          </p>
        </div>
      </div>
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
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold">{table.name}</h2>
            <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
              <span>{table.table_type}</span>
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
          <Button
            size="sm"
            variant="default"
            onClick={handleExplainTable}
            disabled={isExplaining}
          >
            {isExplaining ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Explaining...
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                Explain Table
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        <Tabs className="flex h-full flex-col" defaultValue="columns">
          <div className="border-b border-border px-4">
            <TabsList>
              <TabsTrigger value="columns">
                <Columns className="mr-2 h-4 w-4" />
                Columns ({columns.length})
              </TabsTrigger>
              <TabsTrigger value="relationships">
                <Link2 className="mr-2 h-4 w-4" />
                Relationships (
                {outgoing_relationships.length + incoming_relationships.length})
              </TabsTrigger>
              <TabsTrigger value="stats">
                <BarChart3 className="mr-2 h-4 w-4" />
                Statistics
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto">
            <TabsContent className="p-4" value="columns">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                  <ColumnList columns={columns} />
                </div>
                <div className="lg:col-span-1">
                  <ContextualHelpPanel
                    title="About Columns"
                    content={HELP_CONTENT.columns}
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent className="p-4" value="relationships">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                  <RelationshipList
                    incomingRelationships={incoming_relationships}
                    outgoingRelationships={outgoing_relationships}
                    onNavigateToTable={(tableName) =>
                      activeWorkspaceId && selectTable(tableName, activeWorkspaceId)
                    }
                  />
                </div>
                <div className="lg:col-span-1">
                  <ContextualHelpPanel
                    title="About Relationships"
                    content={HELP_CONTENT.relationships}
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent className="p-4" value="stats">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 space-y-4">
                  <div className="rounded-md border border-border p-4">
                    <h3 className="mb-3 text-sm font-semibold">
                      Table Statistics
                    </h3>
                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Row Count</dt>
                        <dd className="font-mono font-medium">
                          {stats?.row_count.toLocaleString() || "N/A"}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Size</dt>
                        <dd className="font-mono font-medium">
                          {stats?.size_bytes
                            ? `${(stats.size_bytes / 1024).toFixed(2)} KB`
                            : "N/A"}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Last Modified</dt>
                        <dd className="font-mono font-medium">
                          {stats?.last_modified || "N/A"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="rounded-md border border-border p-4">
                    <h3 className="mb-3 text-sm font-semibold">
                      Schema Information
                    </h3>
                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Columns</dt>
                        <dd className="font-mono font-medium">
                          {columns.length}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Indexes</dt>
                        <dd className="font-mono font-medium">
                          {indexes.length}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Relationships</dt>
                        <dd className="font-mono font-medium">
                          {outgoing_relationships.length +
                            incoming_relationships.length}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <div className="lg:col-span-1">
                  <ContextualHelpPanel
                    title="About Statistics"
                    content={HELP_CONTENT.statistics}
                  />
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </div>

      {/* Explanation Dialog */}
      <AlertDialog open={showExplanation} onOpenChange={setShowExplanation}>
        <AlertDialogContent className="max-w-6xl max-h-[85vh] overflow-hidden flex flex-col">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Table Explanation: {selectedTableDetails?.table.name}
            </AlertDialogTitle>
            <AlertDialogDescription>
              AI-generated explanation of the table's purpose and structure
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex-1 overflow-y-auto mt-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-4">
                {isExplaining && (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                )}
                {explanationError && (
                  <div className="rounded-md border border-destructive bg-destructive/10 p-4 text-sm text-destructive">
                    {explanationError}
                  </div>
                )}
                {explanation && !isExplaining && (
                  <div className="prose prose-sm dark:prose-invert max-w-none rounded-lg border border-border bg-card p-6">
                    <ReactMarkdown>{explanation}</ReactMarkdown>
                  </div>
                )}
              </div>
              <div className="lg:col-span-1">
                <ContextualHelpPanel
                  title="About AI Explanations"
                  content={HELP_CONTENT.tableExplanation}
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end mt-4 pt-4 border-t border-border">
            <Button onClick={() => setShowExplanation(false)}>Close</Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
