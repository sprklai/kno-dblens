import {
  AlertCircle,
  Bot,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

import { ChatHistorySidebar } from "@/components/ChatHistorySidebar";
import { Button } from "@/components/ui/button";
import { getModelShortName } from "@/lib/models";
import { cn } from "@/lib/utils";
import { useChatStore, type ChatMessage } from "@/stores/chat-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

const EMPTY_MESSAGES: ChatMessage[] = [];

export function ChatPanel() {
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const getWorkspaceModel = useWorkspaceStore(
    (state) => state.getWorkspaceModel
  );

  const activeSession = useChatStore((state) => state.activeSession);
  const messages = useChatStore(
    (state) => state.activeSession?.messages ?? EMPTY_MESSAGES
  );
  const isLoading = useChatStore((state) => state.isLoading);
  const isStreaming = useChatStore((state) => state.isStreaming);
  const error = useChatStore((state) => state.error);
  const createSession = useChatStore((state) => state.createSession);
  const sendMessage = useChatStore((state) => state.sendMessage);
  const clearError = useChatStore((state) => state.clearError);

  // Use workspace-level model
  const selectedModel = activeWorkspaceId
    ? getWorkspaceModel(activeWorkspaceId)
    : null;

  const [input, setInput] = useState("");
  const [showSidebar, setShowSidebar] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = useCallback(async () => {
    const trimmedInput = input.trim();
    if (!trimmedInput || isLoading || !activeWorkspaceId || !selectedModel)
      return;

    setInput("");

    if (!activeSession) {
      await createSession(activeWorkspaceId);
    }

    await sendMessage(activeWorkspaceId, trimmedInput, selectedModel);
  }, [
    input,
    isLoading,
    activeWorkspaceId,
    activeSession,
    createSession,
    sendMessage,
    selectedModel,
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

  const handleNewChat = useCallback(async () => {
    if (activeWorkspaceId) {
      await createSession(activeWorkspaceId);
    }
  }, [activeWorkspaceId, createSession]);

  const examplePrompts = [
    "What tables are in my database?",
    "Show me the relationships between tables",
    "Which tables have foreign keys?",
    "Explain the schema structure",
  ];

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      {showSidebar && (
        <div className="w-72 shrink-0 border-r border-border">
          <ChatHistorySidebar />
        </div>
      )}

      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSidebar(!showSidebar)}
            >
              <MessageSquare className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="font-semibold">Database Assistant</h2>
                <p className="text-sm text-muted-foreground">
                  Ask questions about your schema
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedModel && (
              <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                {getModelShortName(selectedModel)}
              </span>
            )}
            <Button variant="outline" size="sm" onClick={handleNewChat}>
              <Plus className="mr-2 h-4 w-4" />
              New Chat
            </Button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10">
                <Bot className="h-10 w-10 text-primary" />
              </div>
              <h3 className="mb-2 text-xl font-semibold">
                How can I help you?
              </h3>
              <p className="mb-8 max-w-md text-muted-foreground">
                Ask me anything about your database schema, relationships, or
                how data flows between tables. I can help you understand your
                data structure better.
              </p>
              <div className="grid max-w-lg gap-3 sm:grid-cols-2">
                {examplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    className="rounded-xl border border-border bg-card px-4 py-3 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5"
                    type="button"
                    onClick={() => setInput(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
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
          <div className="mx-6 mb-4 flex items-start gap-3 rounded-xl bg-destructive/10 p-4 text-destructive">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm">{error}</p>
              <button
                className="mt-2 text-xs underline"
                type="button"
                onClick={clearError}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Input Area */}
        <div className="border-t border-border p-6">
          <div className="mx-auto flex max-w-3xl items-end gap-3">
            <div className="relative flex-1">
              <textarea
                ref={inputRef}
                className="max-h-40 min-h-[56px] w-full resize-none rounded-xl border border-border bg-background px-4 py-4 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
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
              className="h-14 w-14 shrink-0 rounded-xl"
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
    <div className={cn("flex gap-4", isUser ? "flex-row-reverse" : "flex-row")}>
      <div
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          isUser ? "bg-primary" : "bg-primary/10"
        )}
      >
        {isUser ? (
          <span className="text-sm font-medium text-primary-foreground">
            You
          </span>
        ) : (
          <Bot className="h-5 w-5 text-primary" />
        )}
      </div>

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
            {message.content ? (
              <ReactMarkdown>{message.content}</ReactMarkdown>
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
