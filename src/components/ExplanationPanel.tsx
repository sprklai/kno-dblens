import { invoke } from "@tauri-apps/api/core";
import {
  AlertCircle,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { useCallback, useState } from "react";
import ReactMarkdown from "react-markdown";

import { AnnotationInput } from "@/components/AnnotationInput";
import { ConfidenceIndicator } from "@/components/ConfidenceIndicator";
import { Evidence, EvidenceList } from "@/components/EvidenceCitation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KeychainStorage } from "@/lib/keychain-storage";
import { cn } from "@/lib/utils";
import { getVercelProvider } from "@/stores/llm";
import { useWorkspaceStore } from "@/stores/workspace-store";

// Helper function to get current verbosity setting from app settings
async function getVerbosity(): Promise<string> {
  try {
    const settings = await invoke<any>("get_app_settings");
    return settings.explanationVerbosity ?? "balanced";
  } catch {
    return "balanced";
  }
}

interface Annotation {
  id: string;
  text: string;
  createdAt: string;
}

interface ExplanationData {
  explanation: string;
  evidence: Evidence[];
  confidence: number;
  cached: boolean;
}

interface ExplanationPanelProps {
  /** Type of entity being explained */
  entityType: "table" | "column" | "relationship";
  /** Name/identifier of the entity */
  entityName: string;
  /** Optional parent entity (e.g., table name for column) */
  parentEntityName?: string;
  /** Current workspace ID */
  workspaceId: string;
  /** Callback when an evidence item is clicked */
  onEvidenceClick?: (evidence: Evidence) => void;
  /** Additional CSS classes */
  className?: string;
}

/**
 * Panel for displaying AI-generated explanations with evidence citations,
 * confidence indicators, and user annotation support.
 */
export function ExplanationPanel({
  entityType,
  entityName,
  parentEntityName,
  workspaceId,
  onEvidenceClick,
  className,
}: ExplanationPanelProps) {
  const [explanation, setExplanation] = useState<ExplanationData | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const getWorkspaceModel = useWorkspaceStore((state) => state.getWorkspaceModel);

  const fetchExplanation = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Get API key from Keychain
      const apiKey = await KeychainStorage.getApiKey(getVercelProvider());
      const model = getWorkspaceModel(workspaceId);
      const verbosity = await getVerbosity();

      let result: ExplanationData;

      switch (entityType) {
        case "table":
          result = await invoke<ExplanationData>("explain_table_command", {
            workspaceId,
            tableName: entityName,
            providerId: getVercelProvider(),
            modelId: model,
            apiKey,
            verbosity,
          });
          break;
        case "column":
          if (!parentEntityName) {
            throw new Error(
              "Parent table name is required for column explanations"
            );
          }
          result = await invoke<ExplanationData>("explain_column_command", {
            workspaceId,
            tableName: parentEntityName,
            columnName: entityName,
            providerId: getVercelProvider(),
            modelId: model,
            apiKey,
            verbosity,
          });
          break;
        case "relationship":
          // For relationships, entityName should be in format "from_table:to_table:from_column:to_column"
          const parts = entityName.split(":");
          if (parts.length !== 4) {
            throw new Error("Invalid relationship identifier format");
          }
          result = await invoke<ExplanationData>(
            "explain_relationship_command",
            {
              workspaceId,
              fromTable: parts[0],
              toTable: parts[1],
              fromColumn: parts[2],
              toColumn: parts[3],
              providerId: getVercelProvider(),
              modelId: model,
              apiKey,
              verbosity,
            }
          );
          break;
        default:
          throw new Error(`Unknown entity type: ${entityType}`);
      }

      setExplanation(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate explanation"
      );
    } finally {
      setIsLoading(false);
    }
  }, [entityType, entityName, parentEntityName, workspaceId, getWorkspaceModel]);

  const handleCopyToClipboard = async () => {
    if (!explanation) return;

    const content = `# ${getTitle()}\n\n${explanation.explanation}\n\n## Evidence\n${explanation.evidence.map((e) => `- ${e.entity_type}: ${e.entity_id}`).join("\n")}`;

    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy to clipboard:", err);
    }
  };

  const handleExportMarkdown = () => {
    if (!explanation) return;

    const content = `# ${getTitle()}\n\n${explanation.explanation}\n\n## Evidence\n${explanation.evidence.map((e) => `- **${e.entity_type}**: \`${e.entity_id}\` - ${e.description}`).join("\n")}\n\n---\n*Generated by Kno - Confidence: ${Math.round(explanation.confidence * 100)}%*`;

    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `explanation-${entityType}-${entityName.replace(/[^a-z0-9]/gi, "-")}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleAddAnnotation = async (text: string) => {
    // In a real implementation, this would call a backend command
    const newAnnotation: Annotation = {
      id: crypto.randomUUID(),
      text,
      createdAt: new Date().toISOString(),
    };
    setAnnotations((prev) => [...prev, newAnnotation]);
  };

  const handleDeleteAnnotation = async (id: string) => {
    // In a real implementation, this would call a backend command
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
  };

  const getTitle = () => {
    switch (entityType) {
      case "table":
        return `Table: ${entityName}`;
      case "column":
        return `Column: ${parentEntityName}.${entityName}`;
      case "relationship":
        return `Relationship: ${entityName.replace(/:/g, " → ")}`;
    }
  };

  const getEntityLabel = () => {
    switch (entityType) {
      case "table":
        return "Table";
      case "column":
        return "Column";
      case "relationship":
        return "Relationship";
    }
  };

  return (
    <div className={cn("rounded-lg border bg-card", className)}>
      {/* Header */}
      <div className="flex items-center justify-between border-b p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="font-medium">{getEntityLabel()} Explanation</span>
          {explanation?.cached && (
            <Badge variant="outline" className="text-xs">
              Cached
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1">
          {explanation && (
            <>
              <Button
                size="icon"
                title="Copy to clipboard"
                variant="ghost"
                onClick={handleCopyToClipboard}
              >
                {copied ? (
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
              <Button
                size="icon"
                title="Export to Markdown"
                variant="ghost"
                onClick={handleExportMarkdown}
              >
                <Download className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button
            disabled={isLoading}
            size="icon"
            title={
              explanation ? "Regenerate explanation" : "Generate explanation"
            }
            variant="ghost"
            onClick={fetchExplanation}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4">
        {/* Initial State */}
        {!explanation && !isLoading && !error && (
          <div className="text-center py-8 text-muted-foreground">
            <Sparkles className="h-8 w-8 mx-auto mb-3 opacity-50" />
            <p className="mb-3">No explanation generated yet.</p>
            <Button onClick={fetchExplanation}>
              <Sparkles className="h-4 w-4 mr-2" />
              Generate Explanation
            </Button>
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div className="text-center py-8 text-muted-foreground">
            <Loader2 className="h-8 w-8 mx-auto mb-3 animate-spin" />
            <p>Generating explanation...</p>
            <p className="text-sm mt-1">This may take a few moments.</p>
          </div>
        )}

        {/* Error State */}
        {error && !isLoading && (
          <div className="rounded-md bg-destructive/10 p-4 text-destructive">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Failed to generate explanation</p>
                <p className="text-sm mt-1">{error}</p>
                <Button
                  className="mt-3"
                  size="sm"
                  variant="outline"
                  onClick={fetchExplanation}
                >
                  Try Again
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Explanation Content */}
        {explanation && !isLoading && (
          <>
            {/* Confidence */}
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Confidence</span>
              <ConfidenceIndicator confidence={explanation.confidence} />
            </div>

            {/* Explanation Text */}
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown>{explanation.explanation}</ReactMarkdown>
            </div>

            {/* Evidence */}
            {explanation.evidence.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">
                  Supporting Evidence
                </p>
                <EvidenceList
                  evidence={explanation.evidence}
                  onEvidenceClick={onEvidenceClick}
                />
              </div>
            )}

            {/* Annotations */}
            <div className="border-t pt-4 mt-4">
              <AnnotationInput
                annotations={annotations}
                onDelete={handleDeleteAnnotation}
                onSubmit={handleAddAnnotation}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
