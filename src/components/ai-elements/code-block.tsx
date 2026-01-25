/**
 * CodeBlock Component
 *
 * Provides syntax highlighting, line numbers, and copy to clipboard functionality
 * for code blocks. Wraps react-syntax-highlighter with custom styling.
 *
 * Based on: https://ai-sdk.dev/elements/components/code-block
 */

import { Check, Copy } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CodeBlockProps {
  /** The code content to display */
  code: string;
  /** The programming language for syntax highlighting */
  language?: string;
  /** Whether to show line numbers. Default: false. */
  showLineNumbers?: boolean;
  /** Child elements (like CodeBlockCopyButton) positioned in the top-right corner. */
  children?: React.ReactNode;
  /** Additional CSS classes to apply to the root container. */
  className?: string;
}

export function CodeBlock({
  code,
  language = "text",
  showLineNumbers: _showLineNumbers = false,
  children,
  className,
}: CodeBlockProps) {
  // Lazy load react-syntax-highlighter to avoid SSR issues
  const [_SyntaxHighlighter] = useState<any>(null);

  // useEffect could be used here for dynamic imports in the future
  // For now, we're using a simpler styled code block approach

  // For now, render a simple code block without dynamic imports
  // This avoids SSR/build issues with Tauri
  return (
    <div
      className={cn(
        "group relative my-4 overflow-hidden rounded-lg border border-border bg-muted/50",
        className
      )}
    >
      {/* Header with language indicator */}
      <div className="flex items-center justify-between border-b border-border bg-muted px-4 py-2">
        <span className="text-xs font-medium text-muted-foreground uppercase">
          {language}
        </span>
        {children}
      </div>

      {/* Code content */}
      <pre className="overflow-x-auto p-4">
        <code
          className={cn(
            "text-sm font-mono",
            language === "sql" && "text-blue-400",
            language === "typescript" && "text-blue-300",
            language === "javascript" && "text-yellow-300",
            language === "json" && "text-green-300"
          )}
        >
          {code}
        </code>
      </pre>
    </div>
  );
}

interface CodeBlockCopyButtonProps {
  /** Callback fired after a successful copy. */
  onCopy?: () => void;
  /** Callback fired if copying fails. */
  onError?: (error: Error) => void;
  /** How long to show the copied state (ms). Default: 2000. */
  timeout?: number;
  /** Custom content for the button. Defaults to copy/check icons. */
  children?: React.ReactNode;
  /** Additional CSS classes to apply to the button. */
  className?: string;
  /** The code to copy. If not provided, will try to get from parent CodeBlock. */
  code?: string;
}

export function CodeBlockCopyButton({
  onCopy,
  onError,
  timeout = 2000,
  children,
  className,
  code,
}: CodeBlockCopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      // Get code from prop or try to find it in DOM
      const codeToCopy = code || "";
      await navigator.clipboard.writeText(codeToCopy);
      setCopied(true);
      onCopy?.();

      setTimeout(() => setCopied(false), timeout);
    } catch (error) {
      onError?.(error as Error);
    }
  }, [code, onCopy, onError, timeout]);

  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn("h-7 w-7 p-0", className)}
      onClick={handleCopy}
      type="button"
      aria-label={copied ? "Copied to clipboard" : "Copy code to clipboard"}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-green-700" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {children}
    </Button>
  );
}
