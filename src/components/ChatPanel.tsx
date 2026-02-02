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
  Hash,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Sparkles,
} from "@/lib/icons";
import { getModelShortName } from "@/lib/models";
import { useChatStore, type ChatTag } from "@/stores/chat-store";
import { useLLMStore } from "@/stores/llm";
import { useWorkspaceStore } from "@/stores/workspace-store";

import {
  AIModelQuickAccess,
  AIModelQuickAccessTrigger,
} from "./ai/AIModelQuickAccess";

const EMPTY_MESSAGES: never[] = [];

export function ChatPanel() {
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const config = useLLMStore((state) => state.config);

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
  const toggleBookmark = useChatStore((state) => state.toggleBookmark);
  const addTagToSession = useChatStore((state) => state.addTagToSession);
  const removeTagFromSession = useChatStore(
    (state) => state.removeTagFromSession
  );
  const tags = useChatStore((state) => state.tags);
  const stopStreaming = useChatStore((state) => state.stopStreaming);
  const regenerateResponse = useChatStore((state) => state.regenerateResponse);

  // Use global model from LLM store
  const selectedModel = config?.modelId || null;

  const [input, setInput] = useState("");
  const [showSidebar, setShowSidebar] = useState(true);
  const [aiModelOpen, setAiModelOpen] = useState(false);
  const [isTagDialogOpen, setIsTagDialogOpen] = useState(false);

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

  const examplePrompts = [
    "What tables are in my database?",
    "Show me the relationships between tables",
    "Which tables have foreign keys?",
    "Explain the schema structure",
  ];

  return (
    <div className="flex h-full bg-background">
      {/* Sidebar */}
      {showSidebar && (
        <div className="w-72 shrink-0 border-r border-border/50 bg-card/50">
          <ChatHistorySidebar />
        </div>
      )}

      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col">
        {/* Minimal Header */}
        <div className="flex items-center justify-between border-b border-border/50 px-6 py-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => setShowSidebar(!showSidebar)}
            >
              <MessageSquare className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                <Sparkles className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Database Assistant
                </h2>
                <p className="text-xs text-muted-foreground">
                  Ask about your schema
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedModel && (
              <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {getModelShortName(selectedModel)}
              </span>
            )}
            <AIModelQuickAccessTrigger onClick={() => setAiModelOpen(true)} />
            {activeSession && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  title={
                    activeSession.is_bookmarked
                      ? "Remove bookmark"
                      : "Add bookmark"
                  }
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
                      variant="ghost"
                      title="Manage tags"
                      className="h-8 text-muted-foreground hover:text-foreground"
                    >
                      <Hash className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {activeSession.tags.length > 0 && (
                      <>
                        <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                          Remove Tag
                        </div>
                        {activeSession.tags.map((tag: ChatTag) => (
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
                      .map((tag: ChatTag) => (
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
                      <MoreHorizontal className="mr-2 h-4 w-4" />
                      Manage Tags
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs font-medium"
              onClick={handleNewChat}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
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
                  icon={
                    <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10">
                      <Bot className="h-6 w-6 text-primary" />
                    </div>
                  }
                  title="Greetings!"
                  description="I'm here to help you understand your database. Ask me anything about your schema, relationships, or data flows."
                >
                  <div className="mt-8 grid max-w-xl gap-2 sm:grid-cols-2">
                    {examplePrompts.map((prompt) => (
                      <button
                        key={prompt}
                        className="rounded-xl border border-border/60 bg-background px-4 py-3 text-left text-[14px] text-foreground/80 transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                        type="button"
                        onClick={() => setInput(prompt)}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </ConversationEmptyState>
              ) : (
                <div className="divide-y divide-border/40">
                  {messages.map((message, index) => (
                    <DatabaseChatMessage
                      key={message.id}
                      message={message}
                      isLastMessage={index === messages.length - 1}
                      isStreaming={isStreaming}
                      onRegenerate={handleRegenerate}
                    />
                  ))}
                </div>
              )}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>
        </div>

        {/* Error Display - refined styling */}
        {error && (
          <div className="mx-auto mb-4 max-w-3xl px-4 sm:px-6">
            <div className="flex items-start gap-3 rounded-xl bg-destructive/10 px-4 py-3 text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1">
                <p className="text-sm">{error}</p>
                <button
                  className="mt-1.5 text-xs font-medium underline opacity-80 hover:opacity-100"
                  type="button"
                  onClick={clearError}
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Input Area - Using PromptInput component */}
        <div className="border-t border-border/50 bg-background/80 p-4 backdrop-blur-sm">
          <div className="mx-auto max-w-3xl">
            <PromptInput
              value={input}
              onChange={setInput}
              onSubmit={() => handleSend()}
              placeholder={
                activeWorkspaceId
                  ? "Ask anything about your database..."
                  : "Connect to a database to start chatting"
              }
              disabled={!activeWorkspaceId}
              isLoading={isLoading}
              isStreaming={isStreaming}
              onStop={stopStreaming}
              minHeight="52px"
              maxHeight="200px"
            />
            <p className="mt-1 text-center text-xs text-muted-foreground">
              AI can make mistakes. Please verify important information.
            </p>
          </div>
        </div>
      </div>
      <AIModelQuickAccess open={aiModelOpen} onOpenChange={setAiModelOpen} />
      <TagManagementDialog
        open={isTagDialogOpen}
        onOpenChange={setIsTagDialogOpen}
      />
    </div>
  );
}
