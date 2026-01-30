/**
 * AI SDK Elements
 *
 * Reusable wrapper components based on AI SDK Elements design patterns.
 * These components are adapted for use in a Tauri + React application.
 *
 * Documentation: https://ai-sdk.dev/elements
 */

// Conversation components
export {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "./conversation";

// PromptInput components
export {
  PromptInput,
  PromptInputTextarea,
  PromptInputSubmit,
} from "./prompt-input";

// CodeBlock components
export { CodeBlock, CodeBlockCopyButton } from "./code-block";

// Artifact components
export {
  Artifact,
  ArtifactHeader,
  ArtifactTitle,
  ArtifactDescription,
  ArtifactActions,
  ArtifactAction,
  ArtifactClose,
  ArtifactContent,
} from "./artifact";

// Database Selector components
export {
  DatabaseSelector,
  DatabaseSelectorContent,
  DatabaseSelectorDescription,
  DatabaseSelectorDialog,
  DatabaseSelectorEmpty,
  DatabaseSelectorGroup,
  DatabaseSelectorInput,
  DatabaseSelectorItem,
  DatabaseSelectorList,
  DatabaseSelectorLogo,
  DatabaseSelectorName,
  DatabaseSelectorTrigger,
} from "./database-selector";
