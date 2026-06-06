import type { Components } from "react-markdown";

import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

import { MessageActions } from "@/components/chat/MessageActions";
import { TagManagementDialog } from "@/components/TagManagementDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertCircle,
  Bookmark,
  Bot,
  ChevronDown,
  Hash,
  History,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Square,
  Tag,
  X,
} from "@/lib/icons";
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
        <code className="rounded-md bg-muted-foreground/10 px-1.5 py-0.5 font-mono text-sm text-foreground/80">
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
    <p className="mb-3 text-[15px] leading-7 text-foreground/90">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 ml-4 list-none space-y-2">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 ml-4 list-decimal space-y-2">{children}</ol>
  ),
  li: ({ children }) => (
    <li className="flex items-start gap-2 text-[15px] text-foreground/90">
      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
      <span className="leading-relaxed">{children}</span>
    </li>
  ),
  h1: ({ children }) => (
    <h1 className="mb-2 mt-4 text-base font-semibold text-foreground">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-2 mt-4 text-sm font-semibold text-foreground">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-1 mt-3 text-sm font-medium text-foreground">
      {children}
    </h3>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-3 border-l-2 border-border pl-3 italic text-muted-foreground">
      {children}
    </blockquote>
  ),
};

/**
 * Floating AI chat panel for database-level questions.
 * Provides a conversational interface to understand database structure,
 * billing flows, relationships, and more.
 * Modern, minimal design inspired by ChatGPT/Perplexity.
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
  const toggleBookmark = useChatStore((state) => state.toggleBookmark);
  const stopStreaming = useChatStore((state) => state.stopStreaming);
  const tags = useChatStore((state) => state.tags);
  const addTagToSession = useChatStore((state) => state.addTagToSession);
  const removeTagFromSession = useChatStore(
    (state) => state.removeTagFromSession
  );
  const regenerateResponse = useChatStore((state) => state.regenerateResponse);

  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [isTagDialogOpen, setIsTagDialogOpen] = useState(false);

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

  const handleToggleBookmark = useCallback(async () => {
    if (activeSession) {
      await toggleBookmark(activeSession.id);
    }
  }, [activeSession, toggleBookmark]);

  const handleAddTag = useCallback(
    async (tagId: string) => {
      if (activeSession) {
        await addTagToSession(activeSession.id, tagId);
      }
    },
    [activeSession, addTagToSession]
  );

  const handleRemoveTag = useCallback(
    async (tagId: string) => {
      if (activeSession) {
        await removeTagFromSession(activeSession.id, tagId);
      }
    },
    [activeSession, removeTagFromSession]
  );

  const handleRegenerate = useCallback(
    async (messageId: string) => {
      await regenerateResponse(messageId);
    },
    [regenerateResponse]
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
          "absolute bottom-0 right-0 flex h-[600px] w-[420px] flex-col overflow-hidden rounded-2xl border border-border/50 bg-card shadow-2xl transition-all duration-300",
          isOpen
            ? "translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-4 scale-95 opacity-0"
        )}
      >
        {/* Header - minimal design */}
        <div className="flex items-center justify-between border-b border-border/50 bg-card px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <Sparkles className="h-4 w-4 text-primary" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Database Assistant</h3>
              <p className="text-xs text-muted-foreground">
                Ask about your schema
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              title={isSidebarOpen ? "Hide history" : "Show history"}
              variant="ghost"
              className="h-8 text-muted-foreground hover:text-foreground"
              onClick={toggleSidebar}
            >
              <History className="h-4 w-4" />
            </Button>
            {activeSession && (
              <>
                <Button
                  size="sm"
                  title={
                    activeSession.is_bookmarked
                      ? "Remove bookmark"
                      : "Add bookmark"
                  }
                  variant="ghost"
                  className="h-8 text-muted-foreground hover:text-foreground"
                  onClick={handleToggleBookmark}
                >
                  <Bookmark
                    className="h-4 w-4"
                    fill={activeSession.is_bookmarked ? "currentColor" : "none"}
                  />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="sm"
                      title="Manage tags"
                      variant="ghost"
                      className="h-8 text-muted-foreground hover:text-foreground"
                    >
                      <Tag className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {activeSession.tags.length > 0 && (
                      <>
                        <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                          Remove Tag
                        </div>
                        {activeSession.tags.map((tag) => (
                          <DropdownMenuItem
                            key={tag.id}
                            onClick={() => handleRemoveTag(tag.id)}
                          >
                            <Hash
                              className="mr-2 h-4 w-4"
                              style={{ color: tag.color }}
                            />
                            {tag.name}
                          </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                      </>
                    )}
                    {tags
                      .filter(
                        (t) => !activeSession.tags.some((st) => st.id === t.id)
                      )
                      .map((tag) => (
                        <DropdownMenuItem
                          key={tag.id}
                          onClick={() => handleAddTag(tag.id)}
                        >
                          <Hash
                            className="mr-2 h-4 w-4"
                            style={{ color: tag.color }}
                          />
                          {tag.name}
                        </DropdownMenuItem>
                      ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setIsTagDialogOpen(true)}>
                      <Tag className="mr-2 h-4 w-4" />
                      Manage Tags
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  title="Select model"
                  variant="ghost"
                  className="h-8 text-xs text-muted-foreground hover:text-foreground"
                >
                  {availableModels.find((m) => m.id === selectedModel)?.name ||
                    "Model"}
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
                      <span className="text-sm font-medium">{model.name}</span>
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
              className="h-8 text-muted-foreground hover:text-foreground"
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
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10">
                <Bot className="h-6 w-6 text-primary" />
              </div>
              <h4 className="mb-2 text-sm font-semibold">How can I help?</h4>
              <p className="mb-6 max-w-[280px] text-xs text-muted-foreground">
                Ask me anything about your database schema, relationships, or
                how data flows between tables.
              </p>
              <div className="w-full space-y-2">
                <p className="text-left text-[11px] font-medium uppercase text-muted-foreground/70">
                  Try asking
                </p>
                {examplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    className="block w-full rounded-lg border border-border/60 bg-background px-3 py-2.5 text-left text-[13px] text-foreground/80 transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                    type="button"
                    onClick={() => setInput(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              {messages.map((message, index) => (
                <ChatMessageBubble
                  key={message.id}
                  message={message}
                  isLastMessage={index === messages.length - 1}
                  isStreaming={isStreaming}
                  onRegenerate={handleRegenerate}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Error Display - refined */}
        {error && (
          <div className="mx-4 mb-2 flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <p className="text-xs">{error}</p>
              <button
                className="mt-1 text-[11px] font-medium underline opacity-80 hover:opacity-100"
                type="button"
                onClick={clearError}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Input Area */}
        <div className="border-t border-border/50 bg-card/50 p-3 backdrop-blur-sm">
          <div className="flex items-end gap-2">
            <div className="relative flex-1">
              <textarea
                ref={inputRef}
                className="max-h-32 min-h-[40px] w-full resize-none rounded-lg border border-border/60 bg-background px-3 py-2.5 pr-10 text-[15px] placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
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
            {isStreaming || isLoading ? (
              <Button
                className="h-10 w-10 shrink-0 rounded-lg bg-destructive hover:bg-destructive/90"
                title="Stop generating"
                onClick={stopStreaming}
              >
                <Square className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                className="h-10 w-10 shrink-0 rounded-lg"
                disabled={!input.trim() || !activeWorkspaceId}
                onClick={handleSend}
              >
                <Send className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Tag Management Dialog */}
        <TagManagementDialog
          open={isTagDialogOpen}
          onOpenChange={setIsTagDialogOpen}
        />
      </div>
    </div>
  );
}

/**
 * Individual chat message bubble component.
 * Modern, minimal styling without heavy backgrounds.
 * Includes hover actions for Copy and Rerun functionality.
 */
function ChatMessageBubble({
  message,
  isLastMessage,
  isStreaming,
  onRegenerate,
}: {
  message: ChatMessage;
  isLastMessage: boolean;
  isStreaming: boolean;
  onRegenerate?: (messageId: string) => void;
}) {
  const isUser = message.role === "user";
  const isAssistant = message.role === "assistant";
  const hasContent = Boolean(message.content?.trim());

  // Don't show actions while streaming
  const showActions = hasContent && !isStreaming;

  return (
    <div
      className={cn(
        "group relative flex gap-3 py-4",
        isUser && "bg-background/50"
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
          className="absolute right-0 top-2"
        />
      )}

      {/* Avatar - refined */}
      <div
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
          isUser ? "bg-primary text-primary-foreground" : "bg-primary/10"
        )}
      >
        {isUser ? (
          <span className="text-[10px] font-semibold">You</span>
        ) : (
          <Bot className="h-3.5 w-3.5 text-primary" />
        )}
      </div>

      {/* Message Content - no heavy backgrounds */}
      <div className="flex-1 space-y-1">
        {isUser ? (
          <p className="text-[15px] leading-7 text-foreground">
            {message.content}
          </p>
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
