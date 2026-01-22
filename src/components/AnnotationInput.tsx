import { MessageSquarePlus, Send, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface Annotation {
  id: string;
  text: string;
  createdAt: string;
}

interface AnnotationInputProps {
  /** Existing annotations */
  annotations?: Annotation[];
  /** Callback when a new annotation is submitted */
  onSubmit?: (text: string) => Promise<void>;
  /** Callback when an annotation is deleted */
  onDelete?: (id: string) => Promise<void>;
  /** Placeholder text */
  placeholder?: string;
  /** Additional CSS classes */
  className?: string;
}

/**
 * Component for adding user annotations to explanations.
 * Allows users to provide corrections, clarifications, or additional context.
 */
export function AnnotationInput({
  annotations = [],
  onSubmit,
  onDelete,
  placeholder = "Add your notes or corrections...",
  className,
}: AnnotationInputProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [text, setText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!text.trim() || !onSubmit) return;

    setIsSubmitting(true);
    try {
      await onSubmit(text.trim());
      setText("");
      setIsExpanded(false);
    } catch (error) {
      console.error("Failed to save annotation:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!onDelete) return;
    try {
      await onDelete(id);
    } catch (error) {
      console.error("Failed to delete annotation:", error);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className={cn("space-y-3", className)}>
      {/* Existing Annotations */}
      {annotations.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            Your Notes
          </p>
          <div className="space-y-2">
            {annotations.map((annotation) => (
              <div
                className="group relative rounded-md border bg-muted/50 p-3"
                key={annotation.id}
              >
                <p className="text-sm whitespace-pre-wrap pr-6">
                  {annotation.text}
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  {formatDate(annotation.createdAt)}
                </p>
                {onDelete && (
                  <Button
                    className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                    size="icon"
                    variant="ghost"
                    onClick={() => handleDelete(annotation.id)}
                  >
                    <X className="h-3 w-3" />
                    <span className="sr-only">Delete annotation</span>
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Annotation */}
      {!isExpanded ? (
        <Button
          className="w-full justify-start text-muted-foreground"
          variant="ghost"
          onClick={() => setIsExpanded(true)}
        >
          <MessageSquarePlus className="h-4 w-4 mr-2" />
          Add a note
        </Button>
      ) : (
        <div className="space-y-2">
          <Textarea
            autoFocus
            className="min-h-[80px] resize-none"
            placeholder={placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                handleSubmit();
              }
              if (e.key === "Escape") {
                setIsExpanded(false);
                setText("");
              }
            }}
          />
          <div className="flex justify-between items-center">
            <p className="text-xs text-muted-foreground">
              Press {navigator.platform.includes("Mac") ? "Cmd" : "Ctrl"}+Enter
              to save, Esc to cancel
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setIsExpanded(false);
                  setText("");
                }}
              >
                Cancel
              </Button>
              <Button
                disabled={!text.trim() || isSubmitting}
                size="sm"
                onClick={handleSubmit}
              >
                <Send className="h-3 w-3 mr-1" />
                Save
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
