import {
  Bookmark,
  Hash,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  PenLine,
  Plus,
  Search,
  Settings,
  Tag as TagIcon,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { TagManagementDialog } from "@/components/TagManagementDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { getModelShortName } from "@/lib/models";
import { cn } from "@/lib/utils";
import {
  useChatStore,
  type ChatSessionSummary,
  type ChatTag,
} from "@/stores/chat-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface ChatHistorySidebarProps {
  className?: string;
}

/**
 * Sidebar component showing chat history with search, filtering, and management.
 */
export function ChatHistorySidebar({ className }: ChatHistorySidebarProps) {
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );

  const sessions = useChatStore((state) => state.sessions);
  const activeSession = useChatStore((state) => state.activeSession);
  const tags = useChatStore((state) => state.tags);
  const isLoading = useChatStore((state) => state.isLoading);
  const searchQuery = useChatStore((state) => state.searchQuery);
  const bookmarkedOnly = useChatStore((state) => state.bookmarkedOnly);
  const selectedTagIds = useChatStore((state) => state.selectedTagIds);

  const setSearchQuery = useChatStore((state) => state.setSearchQuery);
  const setBookmarkedOnly = useChatStore((state) => state.setBookmarkedOnly);
  const setSelectedTagIds = useChatStore((state) => state.setSelectedTagIds);
  const loadSessions = useChatStore((state) => state.loadSessions);
  const loadTags = useChatStore((state) => state.loadTags);
  const createSession = useChatStore((state) => state.createSession);
  const selectSession = useChatStore((state) => state.selectSession);
  const deleteSession = useChatStore((state) => state.deleteSession);
  const toggleBookmark = useChatStore((state) => state.toggleBookmark);
  const updateTitle = useChatStore((state) => state.updateTitle);

  const [localSearchQuery, setLocalSearchQuery] = useState(searchQuery);
  const [isTagDialogOpen, setIsTagDialogOpen] = useState(false);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load sessions and tags on mount
  useEffect(() => {
    if (activeWorkspaceId) {
      loadSessions(activeWorkspaceId);
      loadTags();
    }
  }, [activeWorkspaceId]);

  // Reload when filters change
  useEffect(() => {
    if (activeWorkspaceId) {
      loadSessions(activeWorkspaceId);
    }
  }, [activeWorkspaceId, searchQuery, bookmarkedOnly, selectedTagIds]);

  // Debounced search
  const handleSearchChange = useCallback(
    (value: string) => {
      setLocalSearchQuery(value);

      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }

      searchTimeoutRef.current = setTimeout(() => {
        setSearchQuery(value);
      }, 300);
    },
    [setSearchQuery]
  );

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, []);

  const handleCreateSession = useCallback(async () => {
    if (activeWorkspaceId) {
      await createSession(activeWorkspaceId);
    }
  }, [activeWorkspaceId, createSession]);

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      await deleteSession(sessionId);
      if (activeWorkspaceId) {
        await loadSessions(activeWorkspaceId);
      }
    },
    [activeWorkspaceId, deleteSession, loadSessions]
  );

  const toggleTagFilter = useCallback(
    (tagId: string) => {
      if (selectedTagIds.includes(tagId)) {
        setSelectedTagIds(selectedTagIds.filter((id) => id !== tagId));
      } else {
        setSelectedTagIds([...selectedTagIds, tagId]);
      }
    },
    [selectedTagIds, setSelectedTagIds]
  );

  // Group sessions by date
  const groupedSessions = useMemo(() => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);

    const groups: { title: string; sessions: ChatSessionSummary[] }[] = [
      { title: "Today", sessions: [] },
      { title: "Yesterday", sessions: [] },
      { title: "Last 7 Days", sessions: [] },
      { title: "Older", sessions: [] },
    ];

    for (const session of sessions) {
      const sessionDate = new Date(session.updated_at);
      if (sessionDate.toDateString() === today.toDateString()) {
        groups[0].sessions.push(session);
      } else if (sessionDate.toDateString() === yesterday.toDateString()) {
        groups[1].sessions.push(session);
      } else if (sessionDate > lastWeek) {
        groups[2].sessions.push(session);
      } else {
        groups[3].sessions.push(session);
      }
    }

    return groups.filter((g) => g.sessions.length > 0);
  }, [sessions]);

  return (
    <div className={cn("flex h-full w-full flex-col bg-card", className)}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border p-3">
        <h3 className="text-sm font-semibold">Chat History</h3>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            title="Manage tags"
            variant="ghost"
            onClick={() => setIsTagDialogOpen(true)}
          >
            <Hash className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            title="New chat"
            variant="ghost"
            onClick={handleCreateSession}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="p-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
            placeholder="Search chats..."
            type="text"
            value={localSearchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          {localSearchQuery && (
            <button
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              type="button"
              onClick={() => handleSearchChange("")}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1 px-3 pb-2">
        <button
          className={cn(
            "flex items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors",
            bookmarkedOnly
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          )}
          type="button"
          onClick={() => setBookmarkedOnly(!bookmarkedOnly)}
        >
          <Bookmark className="h-3 w-3" />
          Bookmarked
        </button>
        {tags.map((tag) => (
          <TagFilterButton
            key={tag.id}
            isSelected={selectedTagIds.includes(tag.id)}
            tag={tag}
            onToggle={() => toggleTagFilter(tag.id)}
          />
        ))}
      </div>

      {/* Sessions List */}
      <div className="flex-1 overflow-y-auto px-2">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            {searchQuery || bookmarkedOnly || selectedTagIds.length > 0
              ? "No matching chats found"
              : "No chat history yet"}
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {groupedSessions.map((group) => (
              <div key={group.title}>
                <h4 className="mb-1 px-2 text-xs font-medium text-muted-foreground">
                  {group.title}
                </h4>
                <div className="space-y-1">
                  {group.sessions.map((session) => (
                    <SessionItem
                      key={session.id}
                      isActive={activeSession?.id === session.id}
                      session={session}
                      onDelete={() => handleDeleteSession(session.id)}
                      onSelect={() => selectSession(session.id)}
                      onToggleBookmark={() => toggleBookmark(session.id)}
                      onUpdateTitle={(title) => updateTitle(session.id, title)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tag Management Dialog */}
      <TagManagementDialog
        open={isTagDialogOpen}
        onOpenChange={setIsTagDialogOpen}
      />
    </div>
  );
}

interface SessionItemProps {
  session: ChatSessionSummary;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onToggleBookmark: () => void;
  onUpdateTitle: (title: string) => void;
}

function SessionItem({
  session,
  isActive,
  onSelect,
  onDelete,
  onToggleBookmark,
  onUpdateTitle,
}: SessionItemProps) {
  const tags = useChatStore((state) => state.tags);
  const addTagToSession = useChatStore((state) => state.addTagToSession);
  const removeTagFromSession = useChatStore(
    (state) => state.removeTagFromSession
  );

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(session.title);

  const handleAddTag = async (tagId: string) => {
    await addTagToSession(session.id, tagId);
  };

  const handleRemoveTag = async (tagId: string) => {
    await removeTagFromSession(session.id, tagId);
  };

  const availableTags = tags.filter(
    (tag) => !session.tags.some((st) => st.id === tag.id)
  );

  const handleEditTitleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setEditTitle(session.title);
    setIsEditDialogOpen(true);
  };

  const handleSaveTitle = () => {
    const trimmed = editTitle.trim();
    if (trimmed && trimmed !== session.title) {
      onUpdateTitle(trimmed);
    }
    setIsEditDialogOpen(false);
  };

  const handleCancelEdit = () => {
    setEditTitle(session.title);
    setIsEditDialogOpen(false);
  };

  return (
    <>
      <div
        className={cn(
          "group relative flex cursor-pointer items-start gap-2 rounded-lg p-2 transition-colors",
          isActive ? "bg-primary/10" : "hover:bg-muted"
        )}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
      >
        <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1">
            <p className="truncate text-sm font-medium">{session.title}</p>
            {session.is_bookmarked && (
              <Bookmark className="h-3 w-3 shrink-0 fill-primary text-primary" />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {session.message_count} messages
          </p>
          {session.tags.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {session.tags.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center rounded px-1.5 py-0.5 text-xs"
                  style={{
                    backgroundColor: `${tag.color}20`,
                    color: tag.color,
                  }}
                >
                  {tag.name}
                </span>
              ))}
            </div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {getModelShortName(session.model)}
          </p>
        </div>

        {/* Actions dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              className="h-6 w-6 shrink-0 p-0 text-muted-foreground hover:text-foreground"
              size="sm"
              variant="ghost"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="max-h-[400px] overflow-y-auto"
          >
            <DropdownMenuItem onClick={handleEditTitleClick}>
              <PenLine className="mr-2 h-4 w-4" />
              Edit Name
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onToggleBookmark}>
              <Bookmark className="mr-2 h-4 w-4" />
              {session.is_bookmarked ? "Remove Bookmark" : "Bookmark"}
            </DropdownMenuItem>

            {/* Tag management submenu */}
            {availableTags.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                  Add Tag
                </div>
                {availableTags.map((tag) => (
                  <DropdownMenuItem
                    key={tag.id}
                    onClick={() => handleAddTag(tag.id)}
                  >
                    <TagIcon
                      className="mr-2 h-4 w-4"
                      style={{ color: tag.color }}
                    />
                    {tag.name}
                  </DropdownMenuItem>
                ))}
              </>
            )}

            {session.tags.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                  Remove Tag
                </div>
                {session.tags.map((tag) => (
                  <DropdownMenuItem
                    key={tag.id}
                    onClick={() => handleRemoveTag(tag.id)}
                  >
                    <TagIcon
                      className="mr-2 h-4 w-4"
                      style={{ color: tag.color }}
                    />
                    {tag.name}
                  </DropdownMenuItem>
                ))}
              </>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={onDelete}>
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Edit Title Dialog - rendered outside the clickable div */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Chat Name</DialogTitle>
            <DialogDescription>
              Enter a new name for this chat session.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleSaveTitle();
              } else if (e.key === "Escape") {
                handleCancelEdit();
              }
            }}
            placeholder="Chat name..."
          />
          <DialogFooter>
            <Button variant="outline" onClick={handleCancelEdit}>
              Cancel
            </Button>
            <Button onClick={handleSaveTitle}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface TagFilterButtonProps {
  tag: ChatTag;
  isSelected: boolean;
  onToggle: () => void;
}

function TagFilterButton({ tag, isSelected, onToggle }: TagFilterButtonProps) {
  return (
    <button
      className={cn(
        "flex items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors",
        isSelected
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground hover:bg-muted/80"
      )}
      style={
        isSelected
          ? {}
          : { backgroundColor: `${tag.color}20`, color: tag.color }
      }
      type="button"
      onClick={onToggle}
    >
      <Hash className="h-3 w-3" />
      {tag.name}
    </button>
  );
}
