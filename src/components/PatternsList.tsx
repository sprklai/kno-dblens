import { CheckCircle2, Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Pattern {
  name: string;
  description: string;
  occurrences: number;
  examples?: string[];
  confidence?: number;
}

interface PatternsListProps {
  patterns: Pattern[];
  className?: string;
}

export function PatternsList({ patterns, className }: PatternsListProps) {
  if (patterns.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Info className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No patterns detected</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      {patterns.map((pattern, index) => (
        <div
          key={index}
          className="rounded-lg border bg-card p-4 hover:bg-accent/50 transition-colors"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-medium text-sm">{pattern.name}</h3>
                <Badge variant="outline" className="text-xs">
                  {pattern.occurrences}{" "}
                  {pattern.occurrences === 1 ? "occurrence" : "occurrences"}
                </Badge>
                {pattern.confidence !== undefined && (
                  <Badge
                    variant={
                      pattern.confidence >= 0.8
                        ? "default"
                        : pattern.confidence >= 0.6
                          ? "secondary"
                          : "outline"
                    }
                    className="text-xs"
                  >
                    {Math.round(pattern.confidence * 100)}% confidence
                  </Badge>
                )}
              </div>

              <p className="text-sm text-muted-foreground mt-2">
                {pattern.description}
              </p>

              {pattern.examples && pattern.examples.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs text-muted-foreground mb-1">
                    Examples:
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {pattern.examples.slice(0, 5).map((example, i) => (
                      <code
                        key={i}
                        className="text-xs bg-muted px-2 py-0.5 rounded"
                      >
                        {example}
                      </code>
                    ))}
                    {pattern.examples.length > 5 && (
                      <span className="text-xs text-muted-foreground px-2 py-0.5">
                        +{pattern.examples.length - 5} more
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
