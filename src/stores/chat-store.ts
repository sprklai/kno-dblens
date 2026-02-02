import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { create } from "zustand";

import { cacheService } from "@/lib/cache-service";
import { extractErrorMessage } from "@/lib/error-utils";
import { KeychainStorage } from "@/lib/keychain-storage";
import { DEFAULT_MODEL } from "@/lib/models";
import { getOnlineStatus } from "@/lib/online-status";
import { useLLMStore } from "@/stores/llm";
import { useWorkspaceStore } from "@/stores/workspace-store";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface ChatTag {
  id: string;
  name: string;
  color: string;
}

export interface ChatSession {
  id: string;
  workspace_id: string;
  title: string;
  model: string;
  is_bookmarked: boolean;
  created_at: string;
  updated_at: string;
  messages: ChatMessage[];
  tags: ChatTag[];
}

export interface ChatSessionSummary {
  id: string;
  workspace_id: string;
  title: string;
  model: string;
  is_bookmarked: boolean;
  created_at: string;
  updated_at: string;
  message_count: number;
  tags: ChatTag[];
}

export interface AvailableModel {
  id: string;
  name: string;
  provider: string;
}

interface ChatState {
  // Sessions
  sessions: ChatSessionSummary[];
  activeSession: ChatSession | null;
  availableModels: AvailableModel[];
  selectedModel: string;

  // Workspace tracking
  _currentWorkspaceId: string | null;

  // Tags
  tags: ChatTag[];

  // UI state
  isOpen: boolean;
  isSidebarOpen: boolean;
  isLoading: boolean;
  isStreaming: boolean;
  isOffline: boolean;
  error: string | null;

  // Search
  searchQuery: string;
  bookmarkedOnly: boolean;
  selectedTagIds: string[];

  // Streaming state
  currentStreamingMessage: string;
  streamUnlisten: UnlistenFn | null;

  // Actions - UI
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
  toggleSidebar: () => void;
  setSearchQuery: (query: string) => void;
  setBookmarkedOnly: (value: boolean) => void;
  setSelectedTagIds: (tagIds: string[]) => void;
  setSelectedModel: (model: string) => void;
  clearError: () => void;

  // Actions - Sessions
  loadSessions: (workspaceId: string) => Promise<void>;
  loadAvailableModels: () => Promise<void>;
  createSession: (workspaceId: string) => Promise<void>;
  selectSession: (sessionId: string) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  toggleBookmark: (sessionId: string) => Promise<void>;
  updateTitle: (sessionId: string, title: string) => Promise<void>;
  sendMessage: (
    workspaceId: string,
    message: string,
    model?: string
  ) => Promise<void>;
  regenerateResponse: (assistantMessageId: string) => Promise<void>;

  // Actions - Streaming
  stopStreaming: () => void;

  // Actions - Tags
  loadTags: () => Promise<void>;
  createTag: (name: string, color: string) => Promise<void>;
  deleteTag: (tagId: string) => Promise<void>;
  addTagToSession: (sessionId: string, tagId: string) => Promise<void>;
  removeTagFromSession: (sessionId: string, tagId: string) => Promise<void>;
  clearState: () => void;
}

export const useChatStore = create<ChatState>((set, get) => {
  // Load selected model from localStorage on initialization
  const savedModel =
    typeof window !== "undefined" &&
    localStorage.getItem("dblens_selected_model");
  const initialModel = savedModel || DEFAULT_MODEL;

  // Initial state
  const state: ChatState = {
    // Initial state values
    sessions: [],
    activeSession: null,
    availableModels: [],
    selectedModel: initialModel,
    _currentWorkspaceId: null,
    tags: [],
    isOpen: false,
    isSidebarOpen: true,
    isLoading: false,
    isStreaming: false,
    isOffline: false,
    error: null,
    searchQuery: "",
    bookmarkedOnly: false,
    selectedTagIds: [],
    currentStreamingMessage: "",
    streamUnlisten: null,

    // UI Actions
    openChat: () => set({ isOpen: true }),
    closeChat: () => set({ isOpen: false }),
    toggleChat: () => set((state) => ({ isOpen: !state.isOpen })),
    toggleSidebar: () =>
      set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
    setSearchQuery: (query) => set({ searchQuery: query }),
    setBookmarkedOnly: (value) => set({ bookmarkedOnly: value }),
    setSelectedTagIds: (tagIds) => set({ selectedTagIds: tagIds }),
    setSelectedModel: (model) => {
      // Save to localStorage
      if (typeof window !== "undefined") {
        localStorage.setItem("dblens_selected_model", model);
      }
      set({ selectedModel: model });
    },
    clearError: () => set({ error: null }),

    // Stop streaming
    stopStreaming: () => {
      const { streamUnlisten, isStreaming, isLoading } = get();
      if ((isStreaming || isLoading) && streamUnlisten) {
        streamUnlisten();
      }
      // Always clear both loading and streaming states when stop is called
      set({
        isStreaming: false,
        isLoading: false,
        streamUnlisten: null,
      });
    },

    // Load available models
    loadAvailableModels: async () => {
      try {
        const models = await invoke<AvailableModel[]>(
          "get_available_models_command"
        );
        set({ availableModels: models });
      } catch (error) {
        set({
          error: extractErrorMessage(error),
        });
      }
    },

    // Load sessions for a workspace
    loadSessions: async (workspaceId) => {
      const {
        searchQuery,
        bookmarkedOnly,
        selectedTagIds,
        _currentWorkspaceId,
      } = get();

      // Clear active session if switching to a different workspace
      if (_currentWorkspaceId !== workspaceId) {
        set({ activeSession: null, _currentWorkspaceId: workspaceId });
      }

      set({ isLoading: true, error: null, isOffline: false });

      try {
        const { isOnline } = getOnlineStatus();

        // Try to load from cache first if offline or for instant load
        const cacheKey = cacheService.generateKey({
          workspaceId,
          cacheType: "chat",
          entityType: "sessions",
        });

        const cached = await cacheService.get<ChatSessionSummary[]>(cacheKey);

        if (cached && !isOnline) {
          // Return cached data if offline
          set({ sessions: cached.data, isLoading: false, isOffline: true });
          return;
        }

        // Fetch from backend
        const sessions = await invoke<ChatSessionSummary[]>(
          "list_chat_sessions_command",
          {
            workspaceId,
            searchQuery: searchQuery || null,
            bookmarkedOnly,
            tagIds: selectedTagIds.length > 0 ? selectedTagIds : null,
          }
        );

        set({ sessions, isLoading: false, isOffline: false });

        // Update cache
        await cacheService.set(cacheKey, sessions, {
          workspaceId,
          databaseType: "sqlite", // Will be detected from workspace
          cacheType: "CHAT",
        });
      } catch (error) {
        // If fetch failed and we have cached data, keep it
        const { sessions: cachedSessions } = get();
        if (cachedSessions.length > 0) {
          set({
            isOffline: true,
            isLoading: false,
            error: extractErrorMessage(error),
          });
        } else {
          set({
            error: extractErrorMessage(error),
            isLoading: false,
            isOffline: false,
          });
        }
      }
    },

    // Create a new session
    createSession: async (workspaceId) => {
      const { selectedModel } = get();
      set({ isLoading: true, error: null });

      try {
        const session = await invoke<ChatSession>(
          "create_chat_session_command",
          {
            workspaceId,
            model: selectedModel,
          }
        );
        set({ activeSession: session, isLoading: false });
        // Reload sessions list
        await get().loadSessions(workspaceId);
      } catch (error) {
        set({
          error: extractErrorMessage(error),
          isLoading: false,
        });
      }
    },

    // Select and load a session
    selectSession: async (sessionId) => {
      set({ isLoading: true, error: null, isOffline: false });

      try {
        const { isOnline } = getOnlineStatus();
        const activeWorkspaceId =
          useWorkspaceStore.getState().activeWorkspaceId;

        if (!activeWorkspaceId) {
          throw new Error("No active workspace");
        }

        // Try to load from cache first
        const cacheKey = cacheService.generateKey({
          workspaceId: activeWorkspaceId,
          cacheType: "chat",
          entityType: "session",
          entityId: sessionId,
        });

        const cached = await cacheService.get<ChatSession>(cacheKey);

        if (cached && !isOnline) {
          set({
            activeSession: cached.data,
            selectedModel: cached.data.model,
            isLoading: false,
            isOffline: true,
          });
          return;
        }

        // Fetch from backend
        const session = await invoke<ChatSession>("get_chat_session_command", {
          sessionId,
        });

        set({
          activeSession: session,
          selectedModel: session.model,
          isLoading: false,
          isOffline: false,
        });

        // Update cache
        await cacheService.set(cacheKey, session, {
          workspaceId: activeWorkspaceId,
          databaseType: "sqlite",
          cacheType: "CHAT",
        });
      } catch (error) {
        // If fetch failed and we have cached data, keep it
        const { activeSession: cachedSession } = get();
        if (cachedSession) {
          set({
            isOffline: true,
            isLoading: false,
            error: extractErrorMessage(error),
          });
        } else {
          set({
            error: extractErrorMessage(error),
            isLoading: false,
            isOffline: false,
          });
        }
      }
    },

    // Delete a session
    deleteSession: async (sessionId) => {
      const { activeSession } = get();
      set({ isLoading: true, error: null });

      try {
        await invoke("delete_chat_session_command", { sessionId });

        // Clear active session if it was deleted
        if (activeSession?.id === sessionId) {
          set({ activeSession: null });
        }

        set({ isLoading: false });
      } catch (error) {
        set({
          error: extractErrorMessage(error),
          isLoading: false,
        });
      }
    },

    // Toggle bookmark
    toggleBookmark: async (sessionId) => {
      try {
        const isBookmarked = await invoke<boolean>(
          "toggle_chat_bookmark_command",
          {
            sessionId,
          }
        );

        // Update local state
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId ? { ...s, is_bookmarked: isBookmarked } : s
          ),
          activeSession:
            state.activeSession?.id === sessionId
              ? { ...state.activeSession, is_bookmarked: isBookmarked }
              : state.activeSession,
        }));
      } catch (error) {
        set({
          error: extractErrorMessage(error),
        });
      }
    },

    // Update title
    updateTitle: async (sessionId, title) => {
      try {
        await invoke("update_chat_title_command", { sessionId, title });

        // Update local state
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId ? { ...s, title } : s
          ),
          activeSession:
            state.activeSession?.id === sessionId
              ? { ...state.activeSession, title }
              : state.activeSession,
        }));
      } catch (error) {
        set({
          error: extractErrorMessage(error),
        });
      }
    },

    // Send a message
    sendMessage: async (workspaceId, message, model) => {
      const { activeSession, selectedModel, streamUnlisten } = get();
      // Use provided model or fall back to store's selected model
      const modelToUse = model || selectedModel;

      if (!activeSession) {
        set({ error: "No active session" });
        return;
      }

      // Set loading state immediately
      set({ isLoading: true, error: null });

      // Clean up previous listener if any
      if (streamUnlisten) {
        streamUnlisten();
      }

      // Add user message to UI immediately
      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: message,
        created_at: new Date().toISOString(),
      };

      // Add placeholder assistant message
      const assistantMessageId = crypto.randomUUID();
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        created_at: new Date().toISOString(),
      };

      set((state) => ({
        activeSession: state.activeSession
          ? {
              ...state.activeSession,
              messages: [
                ...state.activeSession.messages,
                userMessage,
                assistantMessage,
              ],
            }
          : null,
        isStreaming: true,
        error: null,
        currentStreamingMessage: "",
      }));

      try {
        // Set up event listener for streaming chunks
        const unlisten = await listen<{ content: string; is_final: boolean }>(
          "chat-stream-chunk",
          (event) => {
            const { content, is_final } = event.payload;

            set((state) => {
              const newContent = state.currentStreamingMessage + content;

              // Update the assistant message content
              const updatedMessages = state.activeSession?.messages.map((msg) =>
                msg.id === assistantMessageId
                  ? { ...msg, content: newContent }
                  : msg
              );

              // Update message count in sessions list when streaming completes
              const updatedSessions = is_final
                ? state.sessions.map((s) =>
                    s.id === activeSession.id
                      ? { ...s, message_count: s.message_count + 1 }
                      : s
                  )
                : state.sessions;

              return {
                activeSession: state.activeSession
                  ? { ...state.activeSession, messages: updatedMessages || [] }
                  : null,
                sessions: updatedSessions,
                currentStreamingMessage: newContent,
                isLoading: false,
                isStreaming: !is_final,
              };
            });
          }
        );

        set({ streamUnlisten: unlisten });

        // Get provider ID and API key from LLM store
        const llmStore = useLLMStore.getState();
        const llmConfig = llmStore.config;
        const providerId = llmConfig?.providerId || "vercel-ai-gateway";

        // Check if provider requires API key before fetching
        const provider = llmStore.providersWithModels.find(
          (p) => p.id === providerId
        );
        let apiKey = "";
        if (provider?.requiresApiKey) {
          try {
            apiKey = await KeychainStorage.getApiKey(providerId);
          } catch {
            // API key not found - will be handled by backend
            apiKey = "";
          }
        }

        // Call the backend command
        await invoke("database_chat_command", {
          workspaceId,
          sessionId: activeSession.id,
          message,
          providerId,
          model: modelToUse,
          apiKey,
        });
      } catch (error) {
        set((state) => ({
          error: extractErrorMessage(error),
          isLoading: false,
          isStreaming: false,
          // Remove the empty assistant message on error
          activeSession: state.activeSession
            ? {
                ...state.activeSession,
                messages: state.activeSession.messages.filter(
                  (msg) => msg.id !== assistantMessageId
                ),
              }
            : null,
        }));
      }
    },

    // Regenerate an assistant response
    regenerateResponse: async (assistantMessageId) => {
      const { activeSession, sendMessage } = get();
      const activeWorkspaceId = useWorkspaceStore.getState().activeWorkspaceId;

      if (!activeSession || !activeWorkspaceId) {
        set({ error: "No active session or workspace" });
        return;
      }

      // Find the assistant message
      const messageIndex = activeSession.messages.findIndex(
        (msg) => msg.id === assistantMessageId
      );

      if (messageIndex === -1) {
        set({ error: "Message not found" });
        return;
      }

      // Find the preceding user message
      let userMessage: ChatMessage | null = null;
      for (let i = messageIndex - 1; i >= 0; i--) {
        if (activeSession.messages[i].role === "user") {
          userMessage = activeSession.messages[i];
          break;
        }
      }

      if (!userMessage) {
        set({ error: "Could not find the original user message" });
        return;
      }

      // Remove the assistant message from the session
      set((state) => ({
        activeSession: state.activeSession
          ? {
              ...state.activeSession,
              messages: state.activeSession.messages.filter(
                (msg) => msg.id !== assistantMessageId
              ),
            }
          : null,
      }));

      // Re-send the user message to generate a new response
      await sendMessage(activeWorkspaceId, userMessage.content);
    },

    // Tags Actions
    loadTags: async () => {
      try {
        const tags = await invoke<ChatTag[]>("list_chat_tags_command");
        set({ tags });
      } catch (error) {
        set({
          error: extractErrorMessage(error),
        });
      }
    },

    createTag: async (name, color) => {
      try {
        const tag = await invoke<ChatTag>("create_chat_tag_command", {
          name,
          color,
        });
        set((state) => ({ tags: [...state.tags, tag] }));
      } catch (error) {
        set({
          error: extractErrorMessage(error),
        });
      }
    },

    deleteTag: async (tagId) => {
      try {
        await invoke("delete_chat_tag_command", { tagId });
        set((state) => ({
          tags: state.tags.filter((t) => t.id !== tagId),
          selectedTagIds: state.selectedTagIds.filter((id) => id !== tagId),
        }));
      } catch (error) {
        set({
          error: extractErrorMessage(error),
        });
      }
    },

    addTagToSession: async (sessionId, tagId) => {
      try {
        await invoke("add_tag_to_session_command", { sessionId, tagId });

        const { tags } = get();
        const tag = tags.find((t) => t.id === tagId);
        if (!tag) return;

        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId ? { ...s, tags: [...s.tags, tag] } : s
          ),
          activeSession:
            state.activeSession?.id === sessionId
              ? {
                  ...state.activeSession,
                  tags: [...state.activeSession.tags, tag],
                }
              : state.activeSession,
        }));
      } catch (error) {
        set({
          error: extractErrorMessage(error),
        });
      }
    },

    removeTagFromSession: async (sessionId, tagId) => {
      try {
        await invoke("remove_tag_from_session_command", { sessionId, tagId });

        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId
              ? { ...s, tags: s.tags.filter((t) => t.id !== tagId) }
              : s
          ),
          activeSession:
            state.activeSession?.id === sessionId
              ? {
                  ...state.activeSession,
                  tags: state.activeSession.tags.filter((t) => t.id !== tagId),
                }
              : state.activeSession,
        }));
      } catch (error) {
        set({
          error: extractErrorMessage(error),
        });
      }
    },

    // Clear all state when switching workspaces
    clearState: () => {
      // Clean up streaming listener
      const { streamUnlisten } = get();
      if (streamUnlisten) {
        streamUnlisten();
      }

      set({
        sessions: [],
        activeSession: null,
        _currentWorkspaceId: null,
        isLoading: false,
        isStreaming: false,
        isOffline: false,
        error: null,
        currentStreamingMessage: "",
        streamUnlisten: null,
      });
    },
  };

  return state;
});

// Set up event listener for title updates from backend
let titleUpdateUnlisten: UnlistenFn | null = null;

export function initializeTitleUpdateListener() {
  if (titleUpdateUnlisten) {
    return; // Already initialized
  }

  listen<[string, string]>("chat-title-updated", (event) => {
    const [sessionId, newTitle] = event.payload;
    useChatStore.setState((state) => ({
      // Update sessions list
      sessions: state.sessions.map((s) =>
        s.id === sessionId ? { ...s, title: newTitle } : s
      ),
      // Update active session if it matches
      activeSession:
        state.activeSession?.id === sessionId
          ? { ...state.activeSession, title: newTitle }
          : state.activeSession,
    }));
  }).then((unlisten) => {
    titleUpdateUnlisten = unlisten;
  });
}

export function cleanupTitleUpdateListener() {
  titleUpdateUnlisten?.();
  titleUpdateUnlisten = null;
}
