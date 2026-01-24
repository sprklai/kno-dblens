/**
 * DatabaseChatMessage Component
 *
 * A reusable chat message component that handles both text and code/SQL display.
 * Automatically detects SQL code blocks and renders them with syntax highlighting.
 * Uses the AI SDK Elements CodeBlock component for code display.
 */

import { Bot, Loader2, User } from "lucide-react";
import ReactMarkdown from "react-markdown";

import type { ChatMessage } from "@/stores/chat-store";

import {
  CodeBlock,
  CodeBlockCopyButton,
} from "@/components/ai-elements/code-block";
import { cn } from "@/lib/utils";

interface DatabaseChatMessageProps {
  /** The message to display */
  message: ChatMessage;
  /** Whether this is the last message in the list */
  isLastMessage?: boolean;
  /** Whether the assistant is currently streaming */
  isStreaming?: boolean;
}

/**
 * Extracts code blocks from markdown text and returns them with their language.
 */
function extractCodeBlocks(text: string): Array<{
  code: string;
  language: string;
  startIndex: number;
  endIndex: number;
}> {
  const codeBlockRegex = /```(\w+)?\n([\s\S]*?)```/g;
  const blocks: Array<{
    code: string;
    language: string;
    startIndex: number;
    endIndex: number;
  }> = [];
  let match;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    blocks.push({
      code: match[2]?.trim() || "",
      language: match[1]?.toLowerCase() || "text",
      startIndex: match.index,
      endIndex: match.index + match[0].length,
    });
  }

  return blocks;
}

/**
 * Custom renderer for markdown content that detects code blocks
 * and renders them with proper syntax highlighting.
 */
function MarkdownContent({ content }: { content: string }) {
  const codeBlocks = extractCodeBlocks(content);

  // If no code blocks found, use standard markdown renderer
  if (codeBlocks.length === 0) {
    return (
      <ReactMarkdown
        components={{
          // Custom paragraph renderer
          p: ({ children }) => (
            <p className="text-sm leading-relaxed">{children}</p>
          ),
          // Custom list renderer
          ul: ({ children }) => (
            <ul className="list-inside list-disc text-sm">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-inside list-decimal text-sm">{children}</ol>
          ),
          // Custom code renderer for inline code
          code: ({ className, children }) => {
            const match = /language-(\w+)/.exec(className || "");
            return !match ? (
              <code className="rounded bg-muted px-1 py-0.5 text-sm">
                {children}
              </code>
            ) : null;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    );
  }

  // Render with special handling for code blocks
  return (
    <div className="space-y-4">
      {content.split(/(```\w*\n[\s\S]*?```)/).map((part, index) => {
        // Check if this part is a code block
        const codeBlock = codeBlocks.find(
          (block) =>
            content.indexOf(part, block.startIndex) === block.startIndex
        );

        if (codeBlock) {
          const language = codeBlock.language || "text";
          return (
            <CodeBlock
              key={`code-${index}`}
              code={codeBlock.code}
              language={language}
              showLineNumbers={false}
            >
              <CodeBlockCopyButton code={codeBlock.code} />
            </CodeBlock>
          );
        }

        // Regular markdown content
        return (
          <div key={`text-${index}`}>
            <ReactMarkdown
              components={{
                p: ({ children }) => (
                  <p className="text-sm leading-relaxed">{children}</p>
                ),
                ul: ({ children }) => (
                  <ul className="list-inside list-disc text-sm">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="list-inside list-decimal text-sm">
                    {children}
                  </ol>
                ),
                code: ({ className, children }) => {
                  const match = /language-(\w+)/.exec(className || "");
                  return !match ? (
                    <code className="rounded bg-muted px-1 py-0.5 text-sm">
                      {children}
                    </code>
                  ) : null;
                },
              }}
            >
              {part}
            </ReactMarkdown>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Chat message bubble component with user/assistant variants.
 */
export function DatabaseChatMessage({
  message,
  isLastMessage = false,
  isStreaming = false,
}: DatabaseChatMessageProps) {
  const isUser = message.role === "user";
  const hasContent = Boolean(message.content?.trim());

  return (
    <div className={cn("flex gap-4", isUser ? "flex-row-reverse" : "flex-row")}>
      {/* Avatar */}
      <div
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          isUser ? "bg-primary" : "bg-primary/10"
        )}
      >
        {isUser ? (
          <User className="h-5 w-5 text-primary-foreground" />
        ) : (
          <Bot className="h-5 w-5 text-primary" />
        )}
      </div>

      {/* Message content */}
      <div
        className={cn(
          "max-w-[80%] rounded-2xl px-5 py-4",
          isUser
            ? "rounded-tr-md bg-primary text-primary-foreground"
            : "rounded-tl-md bg-muted"
        )}
      >
        {isUser ? (
          <p className="text-sm leading-relaxed">{message.content}</p>
        ) : (
          <div className="prose prose-sm dark:prose-invert max-w-none">
            {hasContent ? (
              <MarkdownContent content={message.content} />
            ) : isLastMessage && isStreaming ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Thinking...</span>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
