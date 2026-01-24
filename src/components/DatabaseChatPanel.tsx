import type { Components } from "react-markdown";

import {
  AlertCircle,
  Bot,
  ChevronDown,
  History,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useChatStore, type ChatMessage } from "@/stores/chat-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface DatabaseChatPanelProps {
  className?: string;
}

const EMPTY_MESSAGES: ChatMessage[] = [];

/**
 * Custom markdown components for chat message styling.
 * Provides better visual formatting with proper spacing, colors, and highlights.
 */
const chatMarkdownComponents: Components = {
  code: ({ children, className }) => {
    const isInline = !className;
    if (isInline) {
      return (
        <code className="rounded-md bg-cyan-100 px-1.5 py-0.5 font-mono text-sm font-semibold text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-400">
          {children}
        </code>
      );
    }
    return <code className={className}>{children}</code>;
  },
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  p: ({ children }) => (
    <p className="mb-3 text-sm leading-relaxed text-foreground/90">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 ml-1 list-none space-y-2">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 ml-4 list-decimal space-y-2">{children}</ol>
  ),
  li: ({ children }) => (
    <li className="flex items-start gap-2 text-sm text-foreground/90">
      <span className="mt-1.5 h-1 w-1 flex-shrink-0 rounded-full bg-primary" />
      <span className="leading-relaxed">{children}</span>
    </li>
  ),
  h1: ({ children }) => (
    <h1 className="mb-2 mt-3 text-base font-bold text-foreground">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-2 mt-3 text-sm font-bold text-foreground">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-1 mt-2 text-sm font-semibold text-foreground">
      {children}
    </h3>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-3 border-l-2 border-primary/30 pl-3 italic text-muted-foreground">
      {children}
    </blockquote>
  ),
};

/**
 * Floating AI chat panel for database-level questions.
 * Provides a conversational interface to understand database structure,
 * billing flows, relationships, and more.
 */
export function DatabaseChatPanel({ className }: DatabaseChatPanelProps) {
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );

  const isOpen = useChatStore((state) => state.isOpen);
  const activeSession = useChatStore((state) => state.activeSession);
  const messages = useChatStore(
    (state) => state.activeSession?.messages ?? EMPTY_MESSAGES
  );
  const isLoading = useChatStore((state) => state.isLoading);
  const isStreaming = useChatStore((state) => state.isStreaming);
  const error = useChatStore((state) => state.error);
  const availableModels = useChatStore((state) => state.availableModels);
  const selectedModel = useChatStore((state) => state.selectedModel);
  const isSidebarOpen = useChatStore((state) => state.isSidebarOpen);
  const toggleChat = useChatStore((state) => state.toggleChat);
  const closeChat = useChatStore((state) => state.closeChat);
  const toggleSidebar = useChatStore((state) => state.toggleSidebar);
  const createSession = useChatStore((state) => state.createSession);
  const sendMessage = useChatStore((state) => state.sendMessage);
  const clearError = useChatStore((state) => state.clearError);
  const setSelectedModel = useChatStore((state) => state.setSelectedModel);
  const loadAvailableModels = useChatStore(
    (state) => state.loadAvailableModels
  );

  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  // Load available models on mount
  useEffect(() => {
    loadAvailableModels();
  }, [loadAvailableModels]);

  const handleSend = useCallback(async () => {
    const trimmedInput = input.trim();
    if (!trimmedInput || isLoading || !activeWorkspaceId) return;

    setInput("");

    // Auto-create session if none exists
    if (!activeSession) {
      await createSession(activeWorkspaceId);
    }

    await sendMessage(activeWorkspaceId, trimmedInput);
  }, [
    input,
    isLoading,
    activeWorkspaceId,
    activeSession,
    createSession,
    sendMessage,
  ]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  // Example prompts for users
  const examplePrompts = [
    "What tables are in my database?",
    "Show me the relationships between tables",
    "Which tables have foreign keys?",
    "What are the primary keys in my schema?",
  ];

  return (
    <div className={cn("fixed bottom-6 right-6 z-50", className)}>
      {/* Floating Action Button */}
      <Button
        className={cn(
          "h-14 w-14 rounded-full shadow-lg transition-all duration-300",
          isOpen && "scale-0 opacity-0"
        )}
        onClick={toggleChat}
        title="Ask about your database"
      >
        <MessageSquare className="h-6 w-6" />
      </Button>

      {/* Chat Panel */}
      <div
        className={cn(
          "absolute bottom-0 right-0 flex h-[600px] w-[420px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl transition-all duration-300",
          isOpen
            ? "translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-4 scale-95 opacity-0"
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border bg-linear-to-r from-primary/10 to-primary/5 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20">
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Database Assistant</h3>
              <p className="text-xs text-muted-foreground">
                Ask questions about your schema
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              title={isSidebarOpen ? "Hide history" : "Show history"}
              variant="ghost"
              className="h-8"
              onClick={toggleSidebar}
            >
              <History className="h-4 w-4" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  title="Select model"
                  variant="ghost"
                  className="h-8 text-xs"
                >
                  {availableModels.find((m) => m.id === selectedModel)?.name ||
                    "Select Model"}
                  <ChevronDown className="ml-1 h-3 w-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {availableModels.map((model) => (
                  <DropdownMenuItem
                    key={model.id}
                    onClick={() => setSelectedModel(model.id)}
                  >
                    <div className="flex flex-col">
                      <span className="font-medium">{model.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {model.provider}
                      </span>
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              size="icon"
              title="Close"
              variant="ghost"
              onClick={closeChat}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-8 w-8 text-primary" />
              </div>
              <h4 className="mb-2 font-medium">How can I help you?</h4>
              <p className="mb-6 max-w-[280px] text-sm text-muted-foreground">
                Ask me anything about your database schema, relationships, or
                how data flows between tables.
              </p>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Try asking:
                </p>
                {examplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    className="block w-full rounded-lg border border-border bg-background px-3 py-2 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5"
                    type="button"
                    onClick={() => setInput(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((message, index) => (
                <ChatMessageBubble
                  key={message.id}
                  message={message}
                  isLastMessage={index === messages.length - 1}
                  isStreaming={isStreaming}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Error Display */}
        {error && (
          <div className="mx-4 mb-2 flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <p>{error}</p>
              <button
                className="mt-1 text-xs underline"
                type="button"
                onClick={clearError}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Input Area */}
        <div className="border-t border-border p-4">
          <div className="flex items-end gap-2">
            <div className="relative flex-1">
              <textarea
                ref={inputRef}
                className="max-h-32 min-h-[44px] w-full resize-none rounded-xl border border-border bg-background px-4 py-3 pr-12 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                disabled={isLoading || !activeWorkspaceId}
                placeholder={
                  activeWorkspaceId
                    ? "Ask about your database..."
                    : "Connect to a database first"
                }
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
              />
            </div>
            <Button
              className="h-11 w-11 shrink-0 rounded-xl"
              disabled={!input.trim() || isLoading || !activeWorkspaceId}
              onClick={handleSend}
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Individual chat message bubble component.
 */
function ChatMessageBubble({
  message,
  isLastMessage,
  isStreaming,
}: {
  message: ChatMessage;
  isLastMessage: boolean;
  isStreaming: boolean;
}) {
  const isUser = message.role === "user";

  return (
    <div className={cn("flex gap-3", isUser ? "flex-row-reverse" : "flex-row")}>
      {/* Avatar */}
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          isUser ? "bg-primary" : "bg-primary/20"
        )}
      >
        {isUser ? (
          <span className="text-xs font-medium text-primary-foreground">
            You
          </span>
        ) : (
          <Bot className="h-4 w-4 text-primary" />
        )}
      </div>

      {/* Message Content */}
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-2.5",
          isUser
            ? "rounded-tr-md bg-primary text-primary-foreground"
            : "rounded-tl-md bg-muted"
        )}
      >
        {isUser ? (
          <p className="text-sm">{message.content}</p>
        ) : (
          <div className="prose prose-sm dark:prose-invert max-w-none">
            {message.content ? (
              <ReactMarkdown components={chatMarkdownComponents}>
                {message.content}
              </ReactMarkdown>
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
