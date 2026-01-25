import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Check,
  Database,
  FileText,
  Lightbulb,
  MessageSquare,
  Network,
  Sparkles,
  GitBranch,
  Cable,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ReactFlowProvider } from "reactflow";

import type { ModelOption } from "@/lib/models";

import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorDialog,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorLogo,
  ModelSelectorLogoProps,
  ModelSelectorName,
  ModelSelectorTrigger,
} from "@/components/ai-elements/model-selector";
import { ChatPanel } from "@/components/ChatPanel";
import { DatabaseOverviewPanel } from "@/components/DatabaseOverviewPanel";
import { ERDPanel } from "@/components/ERDPanel";
import { FloatingChatButton } from "@/components/FloatingChatButton";
import { InsightsPanel } from "@/components/InsightsPanel";
import { MetadataPanel } from "@/components/MetadataPanel";
import { SchemaTree } from "@/components/SchemaTree";
import { TableDetailPanel } from "@/components/TableDetailPanel";
import { Button } from "@/components/ui/button";
import {
  AVAILABLE_MODELS,
  getProviderName,
  getModelShortName,
} from "@/lib/models";
import { cn } from "@/lib/utils";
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
  const getWorkspaceModel = useWorkspaceStore(
    (state) => state.getWorkspaceModel
  );
  const setWorkspaceModel = useWorkspaceStore(
    (state) => state.setWorkspaceModel
  );
  const selectedTableName = useSchemaStore((state) => state.selectedTableName);
  const loadSchema = useSchemaStore((state) => state.loadSchema);

  const [activeTab, setActiveTab] = useState<MainTab>("overview");
  const [modelSelectorOpen, setModelSelectorOpen] = useState(false);

  const currentModel = activeWorkspaceId
    ? getWorkspaceModel(activeWorkspaceId)
    : null;

  const handleModelChange = (model: string) => {
    if (activeWorkspaceId) {
      setWorkspaceModel(activeWorkspaceId, model);
    }
    setModelSelectorOpen(false);
  };

  // Group models by provider
  const modelsByProvider = AVAILABLE_MODELS.reduce(
    (acc, model) => {
      const provider = model.provider;
      if (!acc[provider]) {
        acc[provider] = [];
      }
      acc[provider].push(model);
      return acc;
    },
    {} as Record<string, ModelOption[]>
  );

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  useEffect(() => {
    if (!activeWorkspace || activeWorkspace.id !== id) {
      navigate({ to: "/" });
      return;
    }

    if (connectionStatus === "connected") {
      loadSchema(id).catch((err) =>
        console.error("Failed to load schema:", err)
      );
    }
  }, [id, activeWorkspace, connectionStatus, navigate, loadSchema]);

  if (!activeWorkspace || activeWorkspace.id !== id) {
    return (
      <div className="flex h-full items-center justify-center p-12">
        <p className="text-lg text-muted-foreground">Workspace not found</p>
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

  if (connectionStatus === "disconnected") {
    return (
      <div className="flex h-full items-center justify-center p-12">
        <p className="text-lg text-muted-foreground">Database disconnected</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Main Tabs */}
      <div className="shrink-0 border-b border-border bg-card">
        <div className="flex items-center justify-between px-4">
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

          {/* Workspace AI Model Selector */}
          <ModelSelectorDialog
            open={modelSelectorOpen}
            onOpenChange={setModelSelectorOpen}
          >
            <ModelSelectorTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 gap-2">
                <Sparkles className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {currentModel
                    ? getModelShortName(currentModel)
                    : "Select Model"}
                </span>
                <span className="sm:hidden">
                  {currentModel ? getModelShortName(currentModel) : "Model"}
                </span>
              </Button>
            </ModelSelectorTrigger>
            <ModelSelectorContent className="w-[280px] p-0">
              <ModelSelector>
                <div className="flex items-center border-b px-3 py-2">
                  <Sparkles className="mr-2 h-4 w-4 text-muted-foreground" />
                  <ModelSelectorInput placeholder="Search models..." />
                </div>
                <ModelSelectorList>
                  <ModelSelectorEmpty>No models found.</ModelSelectorEmpty>
                  {Object.entries(modelsByProvider).map(
                    ([provider, models]) => (
                      <ModelSelectorGroup
                        key={provider}
                        heading={
                          <div className="flex items-center px-2 py-1.5 text-xs font-medium text-muted-foreground">
                            {getProviderName(provider)}
                          </div>
                        }
                      >
                        {models.map((model) => (
                          <ModelSelectorItem
                            key={model.value}
                            value={model.label}
                            onSelect={() => handleModelChange(model.value)}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <ModelSelectorName>
                                {model.label}
                              </ModelSelectorName>
                              <div className="ml-auto flex items-center gap-2">
                                <ModelSelectorLogo
                                  provider={
                                    model.provider as ModelSelectorLogoProps["provider"]
                                  }
                                  className="h-4 w-4"
                                />
                                {currentModel === model.value && (
                                  <Check className="h-4 w-4 text-primary" />
                                )}
                              </div>
                            </div>
                          </ModelSelectorItem>
                        ))}
                      </ModelSelectorGroup>
                    )
                  )}
                </ModelSelectorList>
              </ModelSelector>
            </ModelSelectorContent>
          </ModelSelectorDialog>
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

            {/* Table Details Panel */}
            <div className="flex-1 overflow-hidden rounded-lg border border-border bg-card">
              {selectedTableName ? (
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
              <ERDPanel />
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
    </div>
  );
}
