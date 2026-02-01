import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ReactFlowProvider } from "reactflow";

import {
  AIModelQuickAccess,
  AIModelQuickAccessTrigger,
} from "@/components/ai/AIModelQuickAccess";
import { ChatPanel } from "@/components/ChatPanel";
import { CollectionDetailPanel } from "@/components/CollectionDetailPanel";
import { DatabaseOverviewPanel } from "@/components/DatabaseOverviewPanel";
import { ERDDispatcher } from "@/components/erd";
import { FloatingChatButton } from "@/components/FloatingChatButton";
import { InsightsPanel } from "@/components/InsightsPanel";
import { MetadataPanel } from "@/components/MetadataPanel";
import { SchemaTree } from "@/components/SchemaTree";
import { TableDetailPanel } from "@/components/TableDetailPanel";
import {
  Cable,
  Database,
  FileText,
  Lightbulb,
  MessageSquare,
  Network,
  AlertTriangle,
} from "@/lib/icons";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat-store";
import { useExplanationStore } from "@/stores/explanationStore";
import { useInsightsStore } from "@/stores/insights-store";
import { useLLMStore } from "@/stores/llm";
import { useOverviewStore } from "@/stores/overview-store";
import { useSchemaStore } from "@/stores/schema-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createFileRoute("/workspace/$id")({
  component: WorkspacePage,
});

type MainTab = "overview" | "schema" | "erd" | "chat" | "insights" | "metadata";

const tabs = [
  {
    id: "overview" as MainTab,
    label: "Overview",
    icon: Database,
  },
  {
    id: "schema" as MainTab,
    label: "Schema",
    icon: Network,
  },
  {
    id: "erd" as MainTab,
    label: "ERD",
    icon: Cable,
  },
  {
    id: "chat" as MainTab,
    label: "Chat",
    icon: MessageSquare,
  },
  {
    id: "insights" as MainTab,
    label: "Insights",
    icon: Lightbulb,
  },
  {
    id: "metadata" as MainTab,
    label: "Metadata",
    icon: FileText,
  },
];

function WorkspacePage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const connectionStatus = useWorkspaceStore((state) => state.connectionStatus);
  const selectedTableName = useSchemaStore((state) => state.selectedTableName);
  const selectedCollectionDetails = useSchemaStore(
    (state) => state.selectedCollectionDetails
  );
  const schema = useSchemaStore((state) => state.schema);
  const isSchemaLoading = useSchemaStore((state) => state.isLoading);
  const selectCollection = useSchemaStore((state) => state.selectCollection);
  const loadSchema = useSchemaStore((state) => state.loadSchema);
  const loadChatSessions = useChatStore((state) => state.loadSessions);
  const clearChatState = useChatStore((state) => state.clearState);
  const clearOverviewState = useOverviewStore((state) => state.clearState);
  const clearExplanationState = useExplanationStore(
    (state) => state.clearState
  );
  // Collection explanation hooks for document databases
  const explainCollection = useExplanationStore(
    (state) => state.explainCollection
  );
  const loadCollectionExplanation = useExplanationStore(
    (state) => state.loadCollectionExplanation
  );
  const collectionExplanations = useExplanationStore(
    (state) => state.collectionExplanations
  );
  const isExplanationLoading = useExplanationStore((state) => state.isLoading);
  const explanationError = useExplanationStore((state) => state.error);
  const clearExplanationError = useExplanationStore(
    (state) => state.clearError
  );
  const selectedCollectionName = useSchemaStore(
    (state) => state.selectedCollectionName
  );
  const clearInsightsState = useInsightsStore((state) => state.clearState);
  const { loadProvidersAndModels, initialize: initializeLLM } = useLLMStore();

  const [activeTab, setActiveTab] = useState<MainTab>("overview");
  const [aiModelOpen, setAiModelOpen] = useState(false);
  const [lastLoadedWorkspaceId, setLastLoadedWorkspaceId] = useState<
    string | null
  >(null);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  useEffect(() => {
    // If activeWorkspaceId doesn't match the route id, navigate away
    // This handles the case where user navigates directly to a workspace that isn't active
    if (activeWorkspaceId !== id) {
      // Also check if the workspace exists in the workspaces array
      // If it exists but isn't active, we could offer to switch, but for now just navigate away
      if (!workspaces.some((ws) => ws.id === id)) {
        navigate({ to: "/" });
        return;
      }
      // Workspace exists but isn't active - the user needs to switch to it first
      return;
    }

    // Check if we're switching to a different workspace
    const isWorkspaceSwitch =
      lastLoadedWorkspaceId !== null && lastLoadedWorkspaceId !== id;

    // If switching workspaces, clear workspace-specific state
    // Note: Schema store handles workspace switching internally in loadSchema()
    // so we don't call clearSchemaState() here to avoid flash of empty state
    if (isWorkspaceSwitch) {
      clearChatState();
      clearOverviewState();
      clearExplanationState();
      clearInsightsState();
    }

    // If we have an activeWorkspace that matches, proceed with loading
    // Schema store handles offline/online logic internally - always call loadSchema
    // It will use cache if available and auto-refresh from backend when connected
    if (activeWorkspace) {
      loadSchema(id).catch((err) =>
        console.error("Failed to load schema:", err)
      );

      // Load chat sessions for this workspace
      loadChatSessions(id).catch((err) =>
        console.error("Failed to load chat sessions:", err)
      );
    }

    // Load AI providers and workspace-specific LLM config on mount
    loadProvidersAndModels().catch((err) =>
      console.error("Failed to load AI providers:", err)
    );

    // Initialize LLM config with workspace ID
    initializeLLM(id).catch((err) =>
      console.error("Failed to load workspace LLM config:", err)
    );

    // Update the last loaded workspace ID
    setLastLoadedWorkspaceId(id);
  }, [
    id,
    activeWorkspace,
    activeWorkspaceId,
    connectionStatus,
    workspaces,
    navigate,
    loadSchema,
    loadChatSessions,
    loadProvidersAndModels,
    initializeLLM,
    clearChatState,
    clearOverviewState,
    clearExplanationState,
    clearInsightsState,
    lastLoadedWorkspaceId,
  ]);

  // Load cached collection explanation when a collection is selected
  // This only loads cached explanations (from Insights tab or previous sessions)
  // Users can click "Refresh" in the Explanation tab to generate new ones
  useEffect(() => {
    if (selectedCollectionName && activeWorkspaceId) {
      const cachedExplanation = collectionExplanations.get(
        selectedCollectionName
      );
      if (!cachedExplanation) {
        loadCollectionExplanation(
          activeWorkspaceId,
          selectedCollectionName
        ).catch((err) =>
          console.debug("No cached explanation for collection:", err)
        );
      }
    }
  }, [
    selectedCollectionName,
    activeWorkspaceId,
    collectionExplanations,
    loadCollectionExplanation,
  ]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setAiModelOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Show "Workspace not found" if the workspace doesn't exist in the workspaces array
  // and the activeWorkspaceId doesn't match the route id
  if (!activeWorkspace && activeWorkspaceId !== id) {
    return (
      <div className="flex h-full items-center justify-center p-12">
        <p className="text-lg text-muted-foreground">Workspace not found</p>
      </div>
    );
  }

  // Show loading state if workspace exists in array but activeWorkspace is not yet set
  // This handles the race condition where workspaces array is updated but the lookup hasn't completed
  if (!activeWorkspace && workspaces.some((ws) => ws.id === id)) {
    return (
      <div className="flex h-full items-center justify-center p-12">
        <p className="text-lg text-muted-foreground">Loading workspace...</p>
      </div>
    );
  }

  if (connectionStatus === "connecting") {
    return (
      <div className="flex h-full items-center justify-center p-12">
        <p className="text-lg text-muted-foreground">
          Connecting to database...
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Disconnected warning banner */}
      {connectionStatus === "disconnected" && (
        <div className="flex items-center gap-3 border-b border-border bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Database disconnected</p>
            <p className="text-xs text-destructive/80">
              Showing cached data. Some features may be limited.
            </p>
          </div>
        </div>
      )}
      {/* Main Tabs */}
      <div className="shrink-0 border-b border-border bg-card">
        <div className="flex items-center justify-between gap-1 px-4">
          <div className="flex gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  className={cn(
                    "relative flex items-center gap-2 px-5 py-4 text-sm font-medium transition-colors",
                    isActive
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {isActive && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="ml-auto flex items-center">
            <AIModelQuickAccessTrigger
              onClick={() => setAiModelOpen(true)}
              showLabel={true}
            />
          </div>
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === "overview" && (
          <div className="h-full overflow-hidden rounded-lg border border-border bg-card">
            <DatabaseOverviewPanel />
          </div>
        )}

        {activeTab === "schema" && (
          <div className="flex h-full gap-4 p-4">
            {/* Schema Tree Panel */}
            <div className="w-80 shrink-0 overflow-hidden rounded-lg border border-border bg-card">
              <div className="h-full overflow-auto">
                <SchemaTree />
              </div>
            </div>

            {/* Details Panel - Table for relational, Collection for document */}
            <div className="flex-1 overflow-hidden rounded-lg border border-border bg-card">
              {schema?.paradigm === "document" ? (
                // Document database - show collection details with AI explanations
                <CollectionDetailPanel
                  collectionDetails={selectedCollectionDetails}
                  isLoading={isSchemaLoading}
                  workspaceId={id}
                  explanation={
                    selectedCollectionName
                      ? (() => {
                          const cached = collectionExplanations.get(
                            selectedCollectionName
                          );
                          return cached
                            ? {
                                explanation: cached.explanation,
                                confidence: cached.confidence,
                              }
                            : null;
                        })()
                      : null
                  }
                  isExplaining={isExplanationLoading}
                  explanationError={explanationError}
                  onRefreshExplanation={() => {
                    if (selectedCollectionName && activeWorkspaceId) {
                      clearExplanationError();
                      explainCollection(
                        activeWorkspaceId,
                        selectedCollectionName
                      ).catch((err) =>
                        console.error(
                          "Failed to generate collection explanation:",
                          err
                        )
                      );
                    }
                  }}
                  onNavigateToCollection={(collectionName) => {
                    if (activeWorkspaceId) {
                      selectCollection(collectionName, activeWorkspaceId);
                    }
                  }}
                />
              ) : selectedTableName ? (
                // Relational database - show table details
                <TableDetailPanel />
              ) : (
                <div className="flex h-full items-center justify-center p-12">
                  <div className="text-center">
                    <Network className="mx-auto mb-4 h-12 w-12 text-muted-foreground/50" />
                    <p className="text-lg font-medium text-muted-foreground">
                      Select a table from the schema tree
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground/70">
                      Choose a table to view its columns, relationships, and AI
                      explanation
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "erd" && (
          <div className="h-full overflow-hidden rounded-lg border border-border bg-card">
            <ReactFlowProvider>
              <ERDDispatcher />
            </ReactFlowProvider>
          </div>
        )}

        {activeTab === "chat" && (
          <div className="h-full overflow-hidden rounded-lg border border-border bg-card">
            <ChatPanel />
          </div>
        )}

        {activeTab === "insights" && (
          <div className="h-full overflow-hidden rounded-lg border border-border bg-card">
            <InsightsPanel onNavigateToSchema={() => setActiveTab("schema")} />
          </div>
        )}

        {activeTab === "metadata" && (
          <div className="h-full overflow-hidden rounded-lg border border-border bg-card">
            <MetadataPanel />
          </div>
        )}
      </div>

      {/* Floating Chat Button - always visible */}
      <FloatingChatButton
        activeTab={activeTab}
        onSwitchToChatTab={() => setActiveTab("chat")}
      />

      <AIModelQuickAccess
        open={aiModelOpen}
        onOpenChange={setAiModelOpen}
        workspaceId={id}
      />
    </div>
  );
}
