import { AlertCircle, CheckCircle2, FileSearch, Percent } from "lucide-react";

import type { SchemaInference } from "@/types/schema";

interface SchemaInferencePanelProps {
  schemaInference: SchemaInference;
}

export function SchemaInferencePanel({
  schemaInference,
}: SchemaInferencePanelProps) {
  const getConfidenceColor = (score: number): string => {
    if (score >= 0.9) return "text-emerald-600 dark:text-emerald-400";
    if (score >= 0.7) return "text-green-600 dark:text-green-400";
    if (score >= 0.5) return "text-yellow-600 dark:text-yellow-400";
    return "text-orange-600 dark:text-orange-400";
  };

  const getConfidenceLabel = (score: number): string => {
    if (score >= 0.9) return "Very High";
    if (score >= 0.7) return "High";
    if (score >= 0.5) return "Moderate";
    if (score >= 0.3) return "Low";
    return "Very Low";
  };

  return (
    <div className="space-y-4">
      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-4">
        {/* Confidence Score */}
        <div className="rounded-lg border border-border bg-muted/30 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
            <Percent className="h-4 w-4" />
            <span>Confidence</span>
          </div>
          <div
            className={`text-2xl font-bold ${getConfidenceColor(schemaInference.confidenceScore)}`}
          >
            {(schemaInference.confidenceScore * 100).toFixed(0)}%
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {getConfidenceLabel(schemaInference.confidenceScore)}
          </div>
        </div>

        {/* Documents Sampled */}
        <div className="rounded-lg border border-border bg-muted/30 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
            <FileSearch className="h-4 w-4" />
            <span>Sampled</span>
          </div>
          <div className="text-2xl font-bold text-foreground">
            {schemaInference.documentsSampled.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">documents</div>
        </div>

        {/* Consistency */}
        <div className="rounded-lg border border-border bg-muted/30 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
            {schemaInference.isConsistent ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <AlertCircle className="h-4 w-4 text-amber-500" />
            )}
            <span>Schema</span>
          </div>
          <div
            className={`text-2xl font-bold ${
              schemaInference.isConsistent
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-amber-600 dark:text-amber-400"
            }`}
          >
            {schemaInference.isConsistent ? "Consistent" : "Variable"}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {schemaInference.isConsistent
              ? "All docs share structure"
              : "Documents vary in structure"}
          </div>
        </div>
      </div>

      {/* Confidence Progress Bar */}
      <div className="rounded-lg border border-border p-4">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">Schema Inference Confidence</span>
          <span
            className={`font-semibold ${getConfidenceColor(schemaInference.confidenceScore)}`}
          >
            {(schemaInference.confidenceScore * 100).toFixed(1)}%
          </span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full transition-all ${
              schemaInference.confidenceScore >= 0.9
                ? "bg-emerald-500"
                : schemaInference.confidenceScore >= 0.7
                  ? "bg-green-500"
                  : schemaInference.confidenceScore >= 0.5
                    ? "bg-yellow-500"
                    : "bg-orange-500"
            }`}
            style={{
              width: `${schemaInference.confidenceScore * 100}%`,
            }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {schemaInference.confidenceScore >= 0.9
            ? "The inferred schema closely matches all sampled documents."
            : schemaInference.confidenceScore >= 0.7
              ? "The inferred schema matches most sampled documents with minor variations."
              : schemaInference.confidenceScore >= 0.5
                ? "Documents show moderate variation in structure."
                : "Documents have significant structural differences. Consider reviewing document types."}
        </p>
      </div>

      {/* Document Types Summary */}
      {schemaInference.documentTypes.length > 0 && (
        <div className="rounded-lg border border-border p-4">
          <h4 className="mb-3 text-sm font-medium">
            Detected Document Patterns ({schemaInference.documentTypes.length})
          </h4>
          <div className="space-y-2">
            {schemaInference.documentTypes.slice(0, 5).map((docType) => (
              <div
                key={docType.typeId}
                className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2"
              >
                <div>
                  <span className="font-medium text-foreground">
                    {docType.typeId}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    ({docType.definingFields.slice(0, 3).join(", ")}
                    {docType.definingFields.length > 3 && "..."})
                  </span>
                </div>
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                  {docType.percentage.toFixed(1)}%
                </span>
              </div>
            ))}
            {schemaInference.documentTypes.length > 5 && (
              <p className="text-center text-xs text-muted-foreground">
                +{schemaInference.documentTypes.length - 5} more document types
              </p>
            )}
          </div>
        </div>
      )}

      {/* Interpretation Help */}
      <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4">
        <h4 className="mb-2 text-sm font-medium text-foreground">
          What does this mean?
        </h4>
        <ul className="space-y-1 text-xs text-muted-foreground">
          <li>
            <strong>Confidence Score:</strong> How well the inferred schema
            represents the actual documents.
          </li>
          <li>
            <strong>Consistent Schema:</strong> All documents have the same
            fields (like a relational table).
          </li>
          <li>
            <strong>Variable Schema:</strong> Documents have different fields
            (flexible document structure).
          </li>
          <li>
            <strong>Document Types:</strong> Groups of documents with similar
            structure patterns.
          </li>
        </ul>
      </div>
    </div>
  );
}
