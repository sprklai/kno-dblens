import { Loader2, FileText, Code } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";

import { Button } from "@/components/ui/button";

import { ConfidenceIndicator } from "./ConfidenceIndicator";
import { EvidenceList } from "./EvidenceCitation";
import { QueryStructure } from "./QueryStructure";

interface QueryExplanation {
  query: string;
  structure: {
    tables: string[];
    joins?: Array<{
      type: string;
      table: string;
      condition: string;
    }>;
    filters?: Array<{
      column: string;
      operator: string;
      value: string;
    }>;
    aggregations?: Array<{
      function: string;
      column: string;
      alias?: string;
    }>;
    groupBy?: string[];
    orderBy?: Array<{
      column: string;
      direction: "ASC" | "DESC";
    }>;
    limit?: number;
    offset?: number;
  };
  semanticExplanation: string;
  expectedBehavior: string;
  evidence?: Array<{
    entity_type: string;
    entity_id: string;
    description: string;
  }>;
  confidence?: number;
}

interface QueryExplanationViewProps {
  explanation: QueryExplanation | null;
  isLoading?: boolean;
  error?: string | null;
  onExport?: () => void;
}

export function QueryExplanationView({
  explanation,
  isLoading = false,
  error = null,
  onExport,
}: QueryExplanationViewProps) {
  const [activeTab, setActiveTab] = useState<"structure" | "explanation">(
    "structure"
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="text-sm text-gray-600">Analyzing query...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-lg">
        <h3 className="text-sm font-semibold text-red-800 mb-2">Error</h3>
        <p className="text-sm text-red-700">{error}</p>
      </div>
    );
  }

  if (!explanation) {
    return (
      <div className="flex items-center justify-center py-12 text-gray-500">
        <div className="text-center">
          <Code className="h-12 w-12 mx-auto mb-3 text-gray-400" />
          <p className="text-sm">
            Enter a query and click "Explain Query" to see the analysis
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <Button
            variant={activeTab === "structure" ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab("structure")}
          >
            <Code className="h-4 w-4 mr-2" />
            Query Structure
          </Button>
          <Button
            variant={activeTab === "explanation" ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab("explanation")}
          >
            <FileText className="h-4 w-4 mr-2" />
            Explanation
          </Button>
        </div>
        {onExport && (
          <Button variant="outline" size="sm" onClick={onExport}>
            Export
          </Button>
        )}
      </div>

      <div className="border rounded-lg p-4 bg-white">
        {activeTab === "structure" && (
          <div>
            <h3 className="text-lg font-semibold mb-4">Query Structure</h3>
            <QueryStructure structure={explanation.structure} />
          </div>
        )}

        {activeTab === "explanation" && (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold mb-3">
                Semantic Explanation
              </h3>

              {explanation.confidence !== undefined && (
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm text-gray-600">Confidence</span>
                  <ConfidenceIndicator confidence={explanation.confidence} />
                </div>
              )}

              <div className="prose prose-sm max-w-none mb-4">
                <div className="p-4 bg-white border border-gray-200 rounded-lg">
                  <ReactMarkdown>
                    {explanation.semanticExplanation}
                  </ReactMarkdown>
                </div>
              </div>

              {explanation.evidence && explanation.evidence.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-gray-600">
                    Supporting Evidence
                  </p>
                  <EvidenceList evidence={explanation.evidence} />
                </div>
              )}
            </div>

            <div>
              <h3 className="text-lg font-semibold mb-3">Expected Behavior</h3>
              <div className="prose prose-sm max-w-none">
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                    {explanation.expectedBehavior}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="text-xs text-gray-500 p-3 bg-gray-50 border border-gray-200 rounded">
        <strong>Query:</strong>
        <pre className="mt-2 font-mono text-xs bg-white p-2 rounded border overflow-x-auto">
          {explanation.query}
        </pre>
      </div>
    </div>
  );
}
