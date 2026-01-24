import { AlertCircle, Bot, MessageSquare, Plus, Sparkles } from "lucide-react";
import { useCallback, useState } from "react";

import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
  PromptInput,
} from "@/components/ai-elements";
import { ChatHistorySidebar } from "@/components/ChatHistorySidebar";
import { DatabaseChatMessage } from "@/components/DatabaseChatMessage";
import { Button } from "@/components/ui/button";
import { getModelShortName } from "@/lib/models";
import { useChatStore } from "@/stores/chat-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

const EMPTY_MESSAGES: never[] = [];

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

        {/* Messages Area - Using Conversation component */}
        <div className="flex-1 overflow-hidden">
          <Conversation className="h-full">
            <ConversationContent>
              {messages.length === 0 ? (
                <ConversationEmptyState
                  icon={<Bot className="h-6 w-6 text-primary" />}
                  title="How can I help you?"
                  description="Ask me anything about your database schema, relationships, or how data flows between tables."
                >
                  <div className="mt-8 grid max-w-lg gap-3 sm:grid-cols-2">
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
                </ConversationEmptyState>
              ) : (
                <div className="mx-auto max-w-3xl space-y-6 p-6">
                  {messages.map((message, index) => (
                    <DatabaseChatMessage
                      key={message.id}
                      message={message}
                      isLastMessage={index === messages.length - 1}
                      isStreaming={isStreaming}
                    />
                  ))}
                </div>
              )}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>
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

        {/* Input Area - Using PromptInput component */}
        <div className="border-t border-border p-6">
          <div className="mx-auto max-w-3xl">
            <PromptInput
              value={input}
              onChange={setInput}
              onSubmit={() => handleSend()}
              placeholder={
                activeWorkspaceId
                  ? "Ask about your database..."
                  : "Connect to a database first"
              }
              disabled={isLoading || !activeWorkspaceId}
              isLoading={isLoading}
              minHeight="56px"
              maxHeight="200px"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
