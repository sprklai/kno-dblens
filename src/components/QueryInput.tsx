import { sql, SQLite } from "@codemirror/lang-sql";
import { EditorView } from "@codemirror/view";
import CodeMirror from "@uiw/react-codemirror";
import { Play, History, AlertCircle } from "lucide-react";
import { useState, useCallback, useEffect } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface QueryInputProps {
  value: string;
  onChange: (value: string) => void;
  onExplain: (query: string) => void;
  schema?: {
    tables: Array<{
      name: string;
      columns: Array<{ name: string; type: string }>;
    }>;
  };
  isLoading?: boolean;
  error?: string | null;
  queryHistory?: string[];
  onSelectHistory?: (query: string) => void;
}

export function QueryInput({
  value,
  onChange,
  onExplain,
  schema,
  isLoading = false,
  error = null,
  queryHistory = [],
  onSelectHistory,
}: QueryInputProps) {
  const [validationError, setValidationError] = useState<string | null>(null);

  const validateQuery = useCallback((query: string): boolean => {
    if (!query.trim()) {
      setValidationError("Query cannot be empty");
      return false;
    }

    const trimmedQuery = query.trim().toLowerCase();

    const writeOperations = [
      "insert",
      "update",
      "delete",
      "drop",
      "create",
      "alter",
      "truncate",
    ];
    const hasWriteOperation = writeOperations.some(
      (op) => trimmedQuery.startsWith(op) || trimmedQuery.includes(` ${op} `)
    );

    if (hasWriteOperation) {
      setValidationError("Only SELECT queries are allowed (read-only mode)");
      return false;
    }

    setValidationError(null);
    return true;
  }, []);

  useEffect(() => {
    if (value) {
      validateQuery(value);
    }
  }, [value, validateQuery]);

  const handleExplain = () => {
    if (validateQuery(value)) {
      onExplain(value);
    }
  };

  const handleHistorySelect = (query: string) => {
    onChange(query);
    onSelectHistory?.(query);
  };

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
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">SQL Query</h3>
        <div className="flex items-center gap-2">
          {queryHistory.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <History className="h-4 w-4 mr-2" />
                  History
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-96 max-h-96 overflow-y-auto"
              >
                {queryHistory.map((query, index) => (
                  <DropdownMenuItem
                    key={index}
                    onClick={() => handleHistorySelect(query)}
                    className="font-mono text-xs whitespace-pre-wrap"
                  >
                    {query.length > 100
                      ? `${query.substring(0, 100)}...`
                      : query}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button
            onClick={handleExplain}
            disabled={isLoading || !!validationError || !value.trim()}
            size="sm"
          >
            <Play className="h-4 w-4 mr-2" />
            Explain Query
          </Button>
        </div>
      </div>

      <div className="border rounded-md overflow-hidden">
        <CodeMirror
          value={value}
          height="200px"
          extensions={extensions}
          onChange={onChange}
          theme="light"
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightSpecialChars: true,
            foldGutter: true,
            drawSelection: true,
            dropCursor: true,
            allowMultipleSelections: true,
            indentOnInput: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: true,
            rectangularSelection: true,
            crosshairCursor: true,
            highlightActiveLine: true,
            highlightSelectionMatches: true,
            closeBracketsKeymap: true,
            searchKeymap: true,
            foldKeymap: true,
            completionKeymap: true,
            lintKeymap: true,
          }}
        />
      </div>

      {(validationError || error) && (
        <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{validationError || error}</span>
        </div>
      )}

      <div className="text-xs text-gray-500">
        <p>
          Enter a SELECT query to analyze. Write operations are not allowed.
        </p>
        <p className="mt-1">
          Press{" "}
          <kbd className="px-1 py-0.5 bg-gray-100 border rounded">
            Ctrl+Space
          </kbd>{" "}
          for autocomplete.
        </p>
      </div>
    </div>
  );
}
