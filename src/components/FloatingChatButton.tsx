import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { MessageSquare } from "@/lib/icons";
import { useChatStore } from "@/stores/chat-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface FloatingChatButtonProps {
  onSwitchToChatTab: () => void;
  activeTab: string;
}

/**
 * Floating chat button for quick access to chat functionality.
 * Always visible on workspace pages, positioned at bottom-right.
 */
export function FloatingChatButton({
  onSwitchToChatTab,
  activeTab,
}: FloatingChatButtonProps) {
  const { t } = useTranslation("common");
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const activeSession = useChatStore((state) => state.activeSession);
  const createSession = useChatStore((state) => state.createSession);

  const handleClick = useCallback(async () => {
    if (!activeWorkspaceId) return;

    // If not already on chat tab, switch to it
    if (activeTab !== "chat") {
      onSwitchToChatTab();
    }

    // If no active session, create a new one
    if (!activeSession) {
      await createSession(activeWorkspaceId);
    }
  }, [
    activeWorkspaceId,
    activeTab,
    activeSession,
    createSession,
    onSwitchToChatTab,
  ]);

  // Don't show if no workspace connected
  if (!activeWorkspaceId) {
    return null;
  }

  return (
    <div className="fixed bottom-6 right-6 z-40">
      <Button
        size="icon"
        className="h-14 w-14 rounded-full shadow-lg transition-all duration-300 hover:scale-105"
        onClick={handleClick}
        title={t("chat.openChat")}
      >
        <MessageSquare className="h-6 w-6" />
      </Button>
    </div>
  );
}
