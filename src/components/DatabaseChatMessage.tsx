/**
 * DatabaseChatMessage Component
 *
 * A modern, minimal chat message component inspired by ChatGPT/Perplexity.
 * Features clean typography, subtle visual hierarchy, and refined spacing.
 * Automatically detects SQL code blocks and renders them with syntax highlighting.
 * Includes hover actions (Copy, Rerun) for message interaction.
 */

import ReactMarkdown from "react-markdown";

import type { ChatMessage } from "@/stores/chat-store";

import {
  CodeBlock,
  CodeBlockCopyButton,
} from "@/components/ai-elements/code-block";
import { MessageActions } from "@/components/chat/MessageActions";
import { Bot, Loader2, User } from "@/lib/icons";
import { cn } from "@/lib/utils";

interface DatabaseChatMessageProps {
  /** The message to display */
  message: ChatMessage;
  /** Whether this is the last message in the list */
  isLastMessage?: boolean;
  /** Whether the assistant is currently streaming */
  isStreaming?: boolean;
  /** Callback when regenerate is clicked (for assistant messages) */
  onRegenerate?: (messageId: string) => void;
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
 * Custom renderer for markdown content with refined typography.
 * Optimized for readability with clean spacing and minimal styling.
 */
function MarkdownContent({ content }: { content: string }) {
  const codeBlocks = extractCodeBlocks(content);

  // If no code blocks found, use standard markdown renderer
  if (codeBlocks.length === 0) {
    return (
      <ReactMarkdown
        components={{
          p: ({ children }) => (
            <p className="text-[15px] leading-7 text-foreground/90">
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul className="my-3 ml-4 list-inside list-disc space-y-1.5 text-[15px] text-foreground/90">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-3 ml-4 list-inside list-decimal space-y-1.5 text-[15px] text-foreground/90">
              {children}
            </ol>
          ),
          code: ({ className, children }) => {
            const match = /language-(\w+)/.exec(className || "");
            return !match ? (
              <code className="rounded-md bg-muted-foreground/10 px-1.5 py-0.5 font-mono text-sm text-foreground/80">
                {children}
              </code>
            ) : null;
          },
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">
              {children}
            </strong>
          ),
          h1: ({ children }) => (
            <h1 className="mb-3 mt-4 text-lg font-semibold text-foreground">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2 mt-4 text-base font-semibold text-foreground">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-2 mt-3 text-sm font-semibold text-foreground">
              {children}
            </h3>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-l-2 border-border pl-4 italic text-muted-foreground">
              {children}
            </blockquote>
          ),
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
                  <p className="text-[15px] leading-7 text-foreground/90">
                    {children}
                  </p>
                ),
                ul: ({ children }) => (
                  <ul className="my-3 ml-4 list-inside list-disc space-y-1.5 text-[15px] text-foreground/90">
                    {children}
                  </ul>
                ),
                ol: ({ children }) => (
                  <ol className="my-3 ml-4 list-inside list-decimal space-y-1.5 text-[15px] text-foreground/90">
                    {children}
                  </ol>
                ),
                code: ({ className, children }) => {
                  const match = /language-(\w+)/.exec(className || "");
                  return !match ? (
                    <code className="rounded-md bg-muted-foreground/10 px-1.5 py-0.5 font-mono text-sm text-foreground/80">
                      {children}
                    </code>
                  ) : null;
                },
                strong: ({ children }) => (
                  <strong className="font-semibold text-foreground">
                    {children}
                  </strong>
                ),
                h1: ({ children }) => (
                  <h1 className="mb-3 mt-4 text-lg font-semibold text-foreground">
                    {children}
                  </h1>
                ),
                h2: ({ children }) => (
                  <h2 className="mb-2 mt-4 text-base font-semibold text-foreground">
                    {children}
                  </h2>
                ),
                h3: ({ children }) => (
                  <h3 className="mb-2 mt-3 text-sm font-semibold text-foreground">
                    {children}
                  </h3>
                ),
                blockquote: ({ children }) => (
                  <blockquote className="my-3 border-l-2 border-border pl-4 italic text-muted-foreground">
                    {children}
                  </blockquote>
                ),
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
 * Modern chat message component with minimal, clean design.
 * Removes heavy chat bubbles in favor of subtle visual hierarchy.
 * Includes hover actions for Copy and Rerun functionality.
 */
export function DatabaseChatMessage({
  message,
  isLastMessage = false,
  isStreaming = false,
  onRegenerate,
}: DatabaseChatMessageProps) {
  const isUser = message.role === "user";
  const isAssistant = message.role === "assistant";
  const hasContent = Boolean(message.content?.trim());

  // Don't show actions while streaming
  const showActions = hasContent && !isStreaming;

  return (
    <div
      className={cn(
        "group relative py-6", // Generous vertical spacing
        isUser && "bg-background/50" // Subtle background for user messages
      )}
    >
      {/* Hover actions - positioned in top right */}
      {showActions && (
        <MessageActions
          content={message.content}
          isAssistant={isAssistant}
          onRerun={
            isAssistant && onRegenerate
              ? () => onRegenerate(message.id)
              : undefined
          }
          className="absolute right-4 top-4 sm:right-6"
        />
      )}

      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="flex gap-4">
          {/* Avatar - refined styling */}
          <div
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-opacity",
              isUser
                ? "bg-primary text-primary-foreground"
                : "bg-primary/10 text-primary"
            )}
          >
            {isUser ? (
              <User className="h-4 w-4" />
            ) : (
              <Bot className="h-4 w-4" />
            )}
          </div>

          {/* Message content - no heavy backgrounds */}
          <div className="flex-1 space-y-1">
            {isUser ? (
              <p className="text-[15px] leading-7 text-foreground">
                {message.content}
              </p>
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
      </div>
    </div>
  );
}
