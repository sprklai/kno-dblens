import { Hash, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useChatStore, type ChatTag } from "@/stores/chat-store";

interface TagManagementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PRESET_COLORS = [
  "#3b82f6", // blue
  "#10b981", // green
  "#f59e0b", // amber
  "#ef4444", // red
  "#8b5cf6", // purple
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#f97316", // orange
];

export function TagManagementDialog({
  open,
  onOpenChange,
}: TagManagementDialogProps) {
  const tags = useChatStore((state) => state.tags);
  const createTag = useChatStore((state) => state.createTag);
  const deleteTag = useChatStore((state) => state.deleteTag);

  const [newTagName, setNewTagName] = useState("");
  const [selectedColor, setSelectedColor] = useState(PRESET_COLORS[0]);

  const handleCreateTag = async () => {
    if (!newTagName.trim()) return;

    await createTag(newTagName.trim(), selectedColor);
    setNewTagName("");
    setSelectedColor(PRESET_COLORS[0]);
  };

  const handleDeleteTag = async (tagId: string) => {
    await deleteTag(tagId);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Manage Tags</DialogTitle>
          <DialogDescription>
            Create and manage tags to organize your chat sessions.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Create new tag */}
          <div className="space-y-3">
            <h4 className="text-sm font-medium">Create New Tag</h4>
            <div className="flex gap-2">
              <Input
                placeholder="Tag name"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleCreateTag();
                  }
                }}
              />
              <Button onClick={handleCreateTag} disabled={!newTagName.trim()}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {/* Color picker */}
            <div className="flex gap-2">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  className="h-8 w-8 rounded-full border-2 transition-all hover:scale-110"
                  style={{
                    backgroundColor: color,
                    borderColor:
                      selectedColor === color ? color : "transparent",
                    opacity: selectedColor === color ? 1 : 0.6,
                  }}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                />
              ))}
            </div>
          </div>

          {/* Existing tags */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Existing Tags</h4>
            {tags.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No tags created yet
              </p>
            ) : (
              <div className="space-y-1">
                {tags.map((tag) => (
                  <TagItem
                    key={tag.id}
                    tag={tag}
                    onDelete={() => handleDeleteTag(tag.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface TagItemProps {
  tag: ChatTag;
  onDelete: () => void;
}

function TagItem({ tag, onDelete }: TagItemProps) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 p-2">
      <div className="flex items-center gap-2">
        <div
          className="flex h-6 w-6 items-center justify-center rounded"
          style={{ backgroundColor: `${tag.color}20` }}
        >
          <Hash className="h-3 w-3" style={{ color: tag.color }} />
        </div>
        <span className="text-sm font-medium">{tag.name}</span>
      </div>
      <Button
        size="sm"
        variant="ghost"
        className="h-7 w-7 p-0"
        onClick={onDelete}
      >
        <Trash2 className="h-3 w-3" />
      </Button>
    </div>
  );
}
