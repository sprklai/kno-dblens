import { sql, SQLite } from "@codemirror/lang-sql";
import { EditorView } from "@codemirror/view";
import CodeMirror from "@uiw/react-codemirror";
import { GitCompare, Loader2, ArrowRight } from "@/lib/icons";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useContainerTerm } from "@/hooks/use-terminology";

interface QueryComparison {
  query1: string;
  query2: string;
  structuralDiff: {
    tablesAdded: string[];
    tablesRemoved: string[];
    joinsAdded: string[];
    joinsRemoved: string[];
    filtersAdded: string[];
    filtersRemoved: string[];
    aggregationsChanged: boolean;
    orderingChanged: boolean;
  };
  semanticDiff: string;
  behaviorDifferences: string[];
  recommendations?: string[];
}

interface QueryComparisonViewProps {
  query1: string;
  query2: string;
  onQuery1Change: (value: string) => void;
  onQuery2Change: (value: string) => void;
  onCompare: () => void;
  comparison: QueryComparison | null;
  isLoading?: boolean;
  error?: string | null;
  schema?: {
    tables: Array<{
      name: string;
      columns: Array<{ name: string; type: string }>;
    }>;
  };
}

export function QueryComparisonView({
  query1,
  query2,
  onQuery1Change,
  onQuery2Change,
  onCompare,
  comparison,
  isLoading = false,
  error = null,
  schema,
}: QueryComparisonViewProps) {
  const [activeView, setActiveView] = useState<"structural" | "semantic">(
    "structural"
  );

  // Terminology hook for paradigm-aware labels
  const containerTermPlural = useContainerTerm(true);

  const extensions = [
    sql({
      dialect: SQLite,
      schema: schema?.tables.reduce(
        (acc, table) => {
          acc[table.name] = table.columns.map((col) => col.name);
          return acc;
        },
        {} as Record<string, string[]>
      ),
    }),
    EditorView.lineWrapping,
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Query 1</h3>
          <div className="border rounded-md overflow-hidden">
            <CodeMirror
              value={query1}
              height="200px"
              extensions={extensions}
              onChange={onQuery1Change}
              theme="light"
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: true,
                highlightSpecialChars: true,
                foldGutter: true,
                drawSelection: true,
                bracketMatching: true,
                closeBrackets: true,
                autocompletion: true,
                highlightActiveLine: true,
              }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-medium">Query 2</h3>
          <div className="border rounded-md overflow-hidden">
            <CodeMirror
              value={query2}
              height="200px"
              extensions={extensions}
              onChange={onQuery2Change}
              theme="light"
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: true,
                highlightSpecialChars: true,
                foldGutter: true,
                drawSelection: true,
                bracketMatching: true,
                closeBrackets: true,
                autocompletion: true,
                highlightActiveLine: true,
              }}
            />
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <Button
          onClick={onCompare}
          disabled={isLoading || !query1.trim() || !query2.trim()}
          size="lg"
        >
          <GitCompare className="h-4 w-4 mr-2" />
          Compare Queries
        </Button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <p className="text-sm text-gray-600">Comparing queries...</p>
          </div>
        </div>
      )}

      {comparison && !isLoading && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <Button
              variant={activeView === "structural" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveView("structural")}
            >
              Structural Differences
            </Button>
            <Button
              variant={activeView === "semantic" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveView("semantic")}
            >
              Semantic Differences
            </Button>
          </div>

          <div className="border rounded-lg p-6 bg-white">
            {activeView === "structural" && (
              <div className="space-y-6">
                <h3 className="text-lg font-semibold">
                  Structural Differences
                </h3>

                {(comparison.structuralDiff.tablesAdded.length > 0 ||
                  comparison.structuralDiff.tablesRemoved.length > 0) && (
                  <div>
                    <h4 className="text-sm font-medium mb-2">
                      {containerTermPlural}
                    </h4>
                    <div className="space-y-2">
                      {comparison.structuralDiff.tablesRemoved.map(
                        (table, index) => (
                          <div
                            key={`removed-${index}`}
                            className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded text-sm"
                          >
                            <span className="text-red-600 font-semibold">
                              −
                            </span>
                            <span className="font-mono">{table}</span>
                          </div>
                        )
                      )}
                      {comparison.structuralDiff.tablesAdded.map(
                        (table, index) => (
                          <div
                            key={`added-${index}`}
                            className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded text-sm"
                          >
                            <span className="text-green-600 font-semibold">
                              +
                            </span>
                            <span className="font-mono">{table}</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}

                {(comparison.structuralDiff.joinsAdded.length > 0 ||
                  comparison.structuralDiff.joinsRemoved.length > 0) && (
                  <div>
                    <h4 className="text-sm font-medium mb-2">Joins</h4>
                    <div className="space-y-2">
                      {comparison.structuralDiff.joinsRemoved.map(
                        (join, index) => (
                          <div
                            key={`removed-${index}`}
                            className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded text-sm"
                          >
                            <span className="text-red-600 font-semibold">
                              −
                            </span>
                            <span className="font-mono text-xs">{join}</span>
                          </div>
                        )
                      )}
                      {comparison.structuralDiff.joinsAdded.map(
                        (join, index) => (
                          <div
                            key={`added-${index}`}
                            className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded text-sm"
                          >
                            <span className="text-green-600 font-semibold">
                              +
                            </span>
                            <span className="font-mono text-xs">{join}</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}

                {(comparison.structuralDiff.filtersAdded.length > 0 ||
                  comparison.structuralDiff.filtersRemoved.length > 0) && (
                  <div>
                    <h4 className="text-sm font-medium mb-2">Filters</h4>
                    <div className="space-y-2">
                      {comparison.structuralDiff.filtersRemoved.map(
                        (filter, index) => (
                          <div
                            key={`removed-${index}`}
                            className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded text-sm"
                          >
                            <span className="text-red-600 font-semibold">
                              −
                            </span>
                            <span className="font-mono text-xs">{filter}</span>
                          </div>
                        )
                      )}
                      {comparison.structuralDiff.filtersAdded.map(
                        (filter, index) => (
                          <div
                            key={`added-${index}`}
                            className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded text-sm"
                          >
                            <span className="text-green-600 font-semibold">
                              +
                            </span>
                            <span className="font-mono text-xs">{filter}</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}

                {comparison.structuralDiff.aggregationsChanged && (
                  <div className="p-3 bg-yellow-50 border border-yellow-200 rounded text-sm">
                    <span className="font-medium">⚠</span> Aggregations have
                    changed
                  </div>
                )}

                {comparison.structuralDiff.orderingChanged && (
                  <div className="p-3 bg-yellow-50 border border-yellow-200 rounded text-sm">
                    <span className="font-medium">⚠</span> Ordering has changed
                  </div>
                )}
              </div>
            )}

            {activeView === "semantic" && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-3">
                    Semantic Differences
                  </h3>
                  <div className="prose prose-sm max-w-none">
                    <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                      <p className="text-sm text-gray-700 whitespace-pre-wrap">
                        {comparison.semanticDiff}
                      </p>
                    </div>
                  </div>
                </div>

                {comparison.behaviorDifferences.length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium mb-3">
                      Behavior Differences
                    </h4>
                    <div className="space-y-2">
                      {comparison.behaviorDifferences.map((diff, index) => (
                        <div
                          key={index}
                          className="flex items-start gap-2 p-3 bg-blue-50 border border-blue-200 rounded text-sm"
                        >
                          <ArrowRight className="h-4 w-4 mt-0.5 shrink-0 text-blue-600" />
                          <span className="text-gray-700">{diff}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {comparison.recommendations &&
                  comparison.recommendations.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium mb-3">
                        Recommendations
                      </h4>
                      <div className="space-y-2">
                        {comparison.recommendations.map((rec, index) => (
                          <div
                            key={index}
                            className="flex items-start gap-2 p-3 bg-green-50 border border-green-200 rounded text-sm"
                          >
                            <span className="text-green-600 font-semibold">
                              ✓
                            </span>
                            <span className="text-gray-700">{rec}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
