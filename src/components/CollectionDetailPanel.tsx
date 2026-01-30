import type { Components } from "react-markdown";

import {
  BarChart3,
  Braces,
  Database,
  FileJson,
  Info,
  Link2,
  Loader2,
  Network,
  Percent,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";

import type {
  CollectionDetails,
  DocumentRelationshipMetadata,
} from "@/types/schema";

import { FieldMetadataList } from "@/components/FieldMetadataList";
import { IndexList } from "@/components/IndexList";
import { SchemaInferencePanel } from "@/components/SchemaInferencePanel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { HoverCard, HoverCardContent } from "@/components/ui/hover-card";
import { LoadingState } from "@/components/ui/loading-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Custom markdown components for styled rendering
const markdownComponents: Components = {
  code: ({ children, className }) => {
    const isInline = !className;
    if (isInline) {
      return (
        <code className="rounded-md bg-cyan-100 px-1.5 py-0.5 font-mono text-sm font-semibold text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-400">
          {children}
        </code>
      );
    }
    return <code className={className}>{children}</code>;
  },
  strong: ({ children }) => (
    <strong className="font-semibold text-amber-700 dark:text-amber-400">
      {children}
    </strong>
  ),
  p: ({ children }) => (
    <p className="mb-4 leading-relaxed text-foreground/90">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="mb-4 ml-1 list-none space-y-2">{children}</ul>
  ),
  li: ({ children }) => (
    <li className="flex items-start gap-2 text-foreground/90">
      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
      <span>{children}</span>
    </li>
  ),
  h1: ({ children }) => (
    <h1 className="mb-4 text-lg font-bold text-foreground">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-3 mt-6 text-base font-bold text-foreground">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-4 text-sm font-bold text-foreground">{children}</h3>
  ),
};

interface CollectionDetailPanelProps {
  collectionDetails: CollectionDetails | null;
  isLoading: boolean;
  explanation?: {
    explanation: string;
    confidence: number;
  } | null;
  isExplaining?: boolean;
  explanationError?: string | null;
  onRefreshExplanation?: () => void;
  onNavigateToCollection?: (collectionName: string) => void;
}

export function CollectionDetailPanel({
  collectionDetails,
  isLoading,
  explanation,
  isExplaining = false,
  explanationError = null,
  onRefreshExplanation,
  onNavigateToCollection,
}: CollectionDetailPanelProps) {
  const [showHelpDialog, setShowHelpDialog] = useState(false);

  if (isLoading) {
    return <LoadingState message="Loading collection details..." />;
  }

  if (!collectionDetails) {
    return (
      <EmptyState
        icon={Network}
        title="Select a collection from the schema tree"
        description="Choose a collection to view its fields, relationships, and AI explanation"
      />
    );
  }

  const { collection, fields, indexes, schemaInference, relationships } =
    collectionDetails;

  const formatBytes = (bytes: number | undefined): string => {
    if (bytes === undefined) return "N/A";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-border p-4">
        <div>
          <div className="flex items-center gap-2">
            <FileJson className="h-5 w-5 text-green-600" />
            <h2 className="text-lg font-semibold">{collection.name}</h2>
          </div>
          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <span>{collection.collectionType}</span>
            {collection.estimatedDocumentCount !== undefined && (
              <>
                <span>•</span>
                <span>
                  {collection.estimatedDocumentCount.toLocaleString()} documents
                </span>
              </>
            )}
            {collection.sizeBytes !== undefined && (
              <>
                <span>•</span>
                <span>{formatBytes(collection.sizeBytes)}</span>
              </>
            )}
            {collection.isCapped && (
              <>
                <span>•</span>
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                  Capped
                </span>
              </>
            )}
          </div>
          {collection.comment && (
            <p className="mt-2 text-sm text-muted-foreground">
              {collection.comment}
            </p>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        <Tabs className="flex h-full flex-col" defaultValue="explanation">
          <div className="border-b border-border px-4">
            <TabsList>
              <TabsTrigger value="explanation">
                <Sparkles className="mr-2 h-4 w-4" />
                Explanation
              </TabsTrigger>
              <TabsTrigger value="fields">
                <Braces className="mr-2 h-4 w-4" />
                Fields ({fields.length})
              </TabsTrigger>
              <TabsTrigger value="schema">
                <Percent className="mr-2 h-4 w-4" />
                Schema
              </TabsTrigger>
              <TabsTrigger value="relationships">
                <Link2 className="mr-2 h-4 w-4" />
                Relationships ({relationships.length})
              </TabsTrigger>
              <TabsTrigger value="stats">
                <BarChart3 className="mr-2 h-4 w-4" />
                Statistics
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto">
            {/* Explanation Tab */}
            <TabsContent className="p-4" value="explanation">
              <div className="space-y-4">
                {/* Loading state */}
                {isExplaining && !explanation && (
                  <LoadingState
                    message="Generating AI explanation..."
                    size="lg"
                  />
                )}

                {/* Error state */}
                {explanationError && !explanation && (
                  <ErrorState
                    title="Explanation Failed"
                    message={explanationError}
                    onRetry={onRefreshExplanation}
                    retryLabel="Retry"
                  />
                )}

                {/* Explanation content */}
                {explanation && (
                  <div className="space-y-6">
                    {/* Header bar */}
                    <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Sparkles className="h-5 w-5 text-purple-500" />
                        <span className="text-sm font-medium text-foreground">
                          AI Analysis
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                          {Math.round(explanation.confidence * 100)}% confidence
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Dialog
                          open={showHelpDialog}
                          onOpenChange={setShowHelpDialog}
                        >
                          <DialogTrigger asChild>
                            <Button
                              className="h-8 w-8"
                              size="icon"
                              variant="ghost"
                              aria-label="Show help about AI explanations"
                            >
                              <Info className="h-4 w-4 text-muted-foreground" />
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="max-w-md">
                            <DialogHeader>
                              <DialogTitle className="flex items-center gap-2">
                                <Sparkles className="h-5 w-5 text-purple-700" />
                                About Collection Explanations
                              </DialogTitle>
                              <DialogDescription>
                                Understanding AI-generated collection analysis
                              </DialogDescription>
                            </DialogHeader>
                            <div className="mt-4 space-y-4 text-sm text-muted-foreground">
                              <p>
                                This explanation is generated using AI to help
                                you understand:
                              </p>
                              <ul className="ml-1 space-y-2">
                                <li className="flex items-start gap-2">
                                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
                                  <strong className="text-foreground">
                                    Purpose
                                  </strong>
                                  : What this collection stores
                                </li>
                                <li className="flex items-start gap-2">
                                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
                                  <strong className="text-foreground">
                                    Document Structure
                                  </strong>
                                  : Common fields and patterns
                                </li>
                                <li className="flex items-start gap-2">
                                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-500" />
                                  <strong className="text-foreground">
                                    Relationships
                                  </strong>
                                  : References and embedded documents
                                </li>
                              </ul>
                            </div>
                          </DialogContent>
                        </Dialog>
                        {onRefreshExplanation && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={onRefreshExplanation}
                            disabled={isExplaining}
                          >
                            {isExplaining ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <RefreshCw className="mr-2 h-4 w-4" />
                            )}
                            Refresh
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Explanation content */}
                    <div className="rounded-lg border border-border bg-card p-8">
                      <ReactMarkdown components={markdownComponents}>
                        {explanation.explanation}
                      </ReactMarkdown>
                    </div>
                  </div>
                )}

                {/* Show schema inference summary even without explanation */}
                {!explanation && !isExplaining && !explanationError && (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-border bg-card p-5">
                      <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
                        <Percent className="h-4 w-4 text-blue-500" />
                        Schema Inference
                      </h3>
                      <SchemaInferencePanel schemaInference={schemaInference} />
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>

            {/* Fields Tab */}
            <TabsContent className="p-4" value="fields">
              <div className="space-y-6">
                <div>
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Braces className="h-4 w-4 text-green-600" />
                    Fields ({fields.length})
                    <HoverCard
                      content={
                        <HoverCardContent>
                          <p className="mb-2 text-sm font-semibold">
                            About Fields
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Document fields detected through schema inference.
                            Presence percentage indicates how many documents
                            contain this field.
                          </p>
                        </HoverCardContent>
                      }
                    >
                      <Info className="ml-2 h-3 w-3 text-muted-foreground" />
                    </HoverCard>
                  </h3>
                  <FieldMetadataList fields={fields} />
                </div>
                {indexes.length > 0 && (
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                      <BarChart3 className="h-4 w-4 text-amber-500" />
                      Indexes ({indexes.length})
                    </h3>
                    <IndexList indexes={indexes} />
                  </div>
                )}
              </div>
            </TabsContent>

            {/* Schema Tab */}
            <TabsContent className="p-4" value="schema">
              <div className="space-y-6">
                <div className="rounded-lg border border-border bg-card p-5">
                  <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
                    <Percent className="h-4 w-4 text-blue-500" />
                    Schema Inference Results
                  </h3>
                  <SchemaInferencePanel schemaInference={schemaInference} />
                </div>

                {schemaInference.documentTypes.length > 0 && (
                  <div className="rounded-lg border border-border bg-card p-5">
                    <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
                      <FileJson className="h-4 w-4 text-green-500" />
                      Document Types ({schemaInference.documentTypes.length})
                    </h3>
                    <div className="space-y-4">
                      {schemaInference.documentTypes.map((docType) => (
                        <div
                          key={docType.typeId}
                          className="rounded-md border border-border p-4"
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <span className="font-medium">
                              {docType.typeId}
                            </span>
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                              {docType.percentage.toFixed(1)}% of documents
                            </span>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            <span className="font-medium">
                              Defining fields:{" "}
                            </span>
                            {docType.definingFields.join(", ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>

            {/* Relationships Tab */}
            <TabsContent className="p-4" value="relationships">
              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Link2 className="h-4 w-4 text-purple-500" />
                  Relationships ({relationships.length})
                </h3>
                <DocumentRelationshipList
                  relationships={relationships}
                  currentCollection={collection.name}
                  onNavigateToCollection={onNavigateToCollection}
                />
              </div>
            </TabsContent>

            {/* Statistics Tab */}
            <TabsContent className="p-4" value="stats">
              <div className="space-y-6">
                <div className="rounded-lg border border-border bg-card p-5">
                  <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Database className="h-4 w-4 text-blue-500" />
                    Collection Statistics
                  </h3>
                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Document Count
                      </dt>
                      <dd className="rounded-md bg-emerald-100 px-2.5 py-1 font-mono font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                        {collection.estimatedDocumentCount?.toLocaleString() ||
                          "N/A"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Collection Size
                      </dt>
                      <dd className="rounded-md bg-blue-100 px-2.5 py-1 font-mono font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                        {formatBytes(collection.sizeBytes)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Avg Document Size
                      </dt>
                      <dd className="rounded-md bg-orange-100 px-2.5 py-1 font-mono font-semibold text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">
                        {formatBytes(collection.avgDocumentSize)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Capped Collection
                      </dt>
                      <dd
                        className={`rounded-md px-2.5 py-1 font-mono font-semibold ${
                          collection.isCapped
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                            : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                        }`}
                      >
                        {collection.isCapped ? "Yes" : "No"}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-lg border border-border bg-card p-5">
                  <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Braces className="h-4 w-4 text-green-600" />
                    Schema Information
                  </h3>
                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Fields
                      </dt>
                      <dd className="rounded-md bg-cyan-100 px-2.5 py-1 font-mono font-semibold text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400">
                        {fields.length}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Indexes
                      </dt>
                      <dd className="rounded-md bg-amber-100 px-2.5 py-1 font-mono font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                        {indexes.length}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Relationships
                      </dt>
                      <dd className="rounded-md bg-purple-100 px-2.5 py-1 font-mono font-semibold text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                        {relationships.length}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                      <dt className="font-medium text-muted-foreground">
                        Schema Consistency
                      </dt>
                      <dd
                        className={`rounded-md px-2.5 py-1 font-mono font-semibold ${
                          schemaInference.isConsistent
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                        }`}
                      >
                        {schemaInference.isConsistent
                          ? "Consistent"
                          : "Variable"}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
}

// Document Relationship List Component
interface DocumentRelationshipListProps {
  relationships: DocumentRelationshipMetadata[];
  currentCollection: string;
  onNavigateToCollection?: (collectionName: string) => void;
}

function DocumentRelationshipList({
  relationships,
  currentCollection,
  onNavigateToCollection,
}: DocumentRelationshipListProps) {
  if (relationships.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
        No relationships detected
      </div>
    );
  }

  const getRelationshipIcon = (type: string) => {
    switch (type) {
      case "ManualReference":
        return "🔗";
      case "DbRef":
        return "📎";
      case "Embedded":
        return "📦";
      case "ArrayReference":
        return "📚";
      default:
        return "🔗";
    }
  };

  const getRelationshipLabel = (type: string) => {
    switch (type) {
      case "ManualReference":
        return "Manual Reference";
      case "DbRef":
        return "DBRef";
      case "Embedded":
        return "Embedded";
      case "ArrayReference":
        return "Array Reference";
      default:
        return type;
    }
  };

  return (
    <div className="space-y-3">
      {relationships.map((rel, index) => {
        const isOutgoing = rel.fromCollection === currentCollection;
        const targetCollection = isOutgoing
          ? rel.toCollection
          : rel.fromCollection;

        return (
          <div
            key={`${rel.fromCollection}-${rel.toCollection}-${rel.fieldPath}-${index}`}
            className="rounded-lg border border-border bg-card p-4"
          >
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span>{getRelationshipIcon(rel.relationshipType)}</span>
                <span className="font-medium">
                  {isOutgoing ? "References" : "Referenced by"}
                </span>
                <button
                  type="button"
                  className="font-mono text-blue-600 hover:underline dark:text-blue-400"
                  onClick={() => onNavigateToCollection?.(targetCollection)}
                >
                  {targetCollection}
                </button>
              </div>
              <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                {getRelationshipLabel(rel.relationshipType)}
              </span>
            </div>
            <div className="text-sm text-muted-foreground">
              <span className="font-medium">Field: </span>
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                {rel.fieldPath}
              </code>
              <span className="mx-2">•</span>
              <span className="font-medium">Cardinality: </span>
              <span>{rel.cardinality}</span>
              <span className="mx-2">•</span>
              <span className="font-medium">Confidence: </span>
              <span>{(rel.confidence * 100).toFixed(0)}%</span>
            </div>
            {rel.embedded && (
              <div className="mt-2 text-sm text-muted-foreground">
                <span className="font-medium">Structure: </span>
                <span>
                  {rel.embedded.structure === "Array"
                    ? `Array (avg: ${rel.embedded.avgEmbeddedCount?.toFixed(1) || "N/A"} items)`
                    : "Single document"}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
