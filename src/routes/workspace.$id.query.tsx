import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { QueryComparisonView } from "@/components/QueryComparisonView";
import { QueryExplanationView } from "@/components/QueryExplanationView";
import { QueryInput } from "@/components/QueryInput";
import { useWorkspaceStore } from "@/stores/workspace-store";

export const Route = createFileRoute("/workspace/$id/query")({
  component: QueryPage,
});

function QueryPage() {
  const { t } = useTranslation(["query", "workspace"]);
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const connectionStatus = useWorkspaceStore((state) => state.connectionStatus);
  const [query, setQuery] = useState("");
  const [query1, setQuery1] = useState("");
  const [query2, setQuery2] = useState("");
  const [showExplanation, setShowExplanation] = useState(false);
  const [showComparison, setShowComparison] = useState(false);

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId);

  useEffect(() => {
    if (!activeWorkspace || activeWorkspace.id !== id) {
      navigate({ to: "/" });
      return;
    }
  }, [id, activeWorkspace, navigate]);

  if (!activeWorkspace || activeWorkspace.id !== id) {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">
          {t("messages.workspaceNotFound", { ns: "workspace" })}
        </p>
      </div>
    );
  }

  if (connectionStatus !== "connected") {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">
          {t("messages.databaseNotConnected", { ns: "workspace" })}
        </p>
      </div>
    );
  }

  const handleExplainQuery = () => {
    if (query.trim()) {
      setShowExplanation(true);
      setShowComparison(false);
    }
  };

  const handleCompareQueries = () => {
    setShowComparison(true);
    setShowExplanation(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <QueryInput
          value={query}
          onChange={setQuery}
          onExplain={handleExplainQuery}
        />
      </div>

      {showExplanation && query.trim() && (
        <div className="rounded-lg border border-border bg-card p-4">
          <QueryExplanationView
            explanation={null}
            isLoading={false}
            error={null}
          />
        </div>
      )}

      {showComparison && (
        <div className="rounded-lg border border-border bg-card p-4">
          <QueryComparisonView
            query1={query1}
            query2={query2}
            onQuery1Change={setQuery1}
            onQuery2Change={setQuery2}
            onCompare={handleCompareQueries}
            comparison={null}
            isLoading={false}
            error={null}
          />
        </div>
      )}
    </div>
  );
}
