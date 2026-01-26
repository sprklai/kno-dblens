import { Check, Edit2, Eye, EyeOff, Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import type { ProviderWithKeyStatus, TestResult } from "@/lib/models";

import { SettingsSection } from "@/components/settings-section";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useLLMStore } from "@/stores/llm";

// Provider categories
const AI_GATEWAY_PROVIDERS = ["vercel-ai-gateway", "openrouter"];
const AI_PROVIDERS = ["openai", "anthropic", "gemini"];
const LOCAL_PROVIDERS = ["ollama"];

// Note: Anthropic models are available through OpenRouter and Vercel AI Gateway
// Anthropic doesn't provide a direct OpenAI-compatible API

interface ProviderCardProps {
  provider: ProviderWithKeyStatus;
  isDefault: boolean;
  onSetDefault: (providerId: string) => void;
  onConfigure: (provider: ProviderWithKeyStatus) => void;
  onEdit: (provider: ProviderWithKeyStatus) => void;
  onDelete: (provider: ProviderWithKeyStatus) => void;
  onRefreshOllamaModels?: () => Promise<void>;
}

function ProviderCard({
  provider,
  isDefault,
  onSetDefault,
  onConfigure,
  onEdit,
  onDelete,
  onRefreshOllamaModels,
}: ProviderCardProps) {
  const [showApiKey, setShowApiKey] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { getApiKey, saveApiKeyForProvider, testProviderConnection, loadProvidersWithKeyStatus } = useLLMStore();

  useEffect(() => {
    if (provider.hasApiKey || !provider.requiresApiKey) {
      getApiKey(provider.id)
        .then(setApiKey)
        .catch(() => setApiKey(""));
    }
  }, [provider.id, provider.hasApiKey, provider.requiresApiKey, getApiKey]);

  const handleSaveApiKey = async () => {
    setIsSaving(true);
    try {
      await saveApiKeyForProvider(provider.id, apiKey);
      setTestResult(null);
      // Refresh provider status to show the API key is saved
      await loadProvidersWithKeyStatus();
      toast.success("API key saved successfully");
    } catch (error) {
      console.error("Failed to save API key:", error);
      toast.error("Failed to save API key");
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey && provider.requiresApiKey) return;

    // Special handling for Anthropic direct provider
    if (provider.id === 'anthropic') {
      setTestResult({
        success: false,
        error: "Direct Anthropic API not yet supported. Please use OpenRouter or Vercel AI Gateway for Claude models instead.",
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await testProviderConnection(provider.id, apiKey);
      setTestResult(result);
    } catch (error) {
      setTestResult({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="rounded-lg border bg-card p-4 space-y-4">
      {/* Header with status */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">{provider.name}</h3>
            {(provider.hasApiKey || !provider.requiresApiKey) && (
              <div className="flex items-center gap-1 text-xs text-green-600">
                <div className="h-2 w-2 rounded-full bg-green-600" />
                <span>{!provider.requiresApiKey ? "Local" : "Configured"}</span>
              </div>
            )}
            {provider.id === 'anthropic' && (
              <div className="flex items-center gap-1 text-xs text-amber-600" title="Use OpenRouter or Vercel AI Gateway for Claude models">
                <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zm1-9a1 1 0 00-2 1 1 0 002 0z" clipRule="evenodd" />
                </svg>
                <span>Use via Gateway</span>
              </div>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{provider.baseUrl}</p>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => onEdit(provider)}
            title="Edit provider"
          >
            <Edit2 className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive"
            onClick={() => onDelete(provider)}
            title="Delete provider"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* API Key Input - only show if provider requires API key */}
      {provider.requiresApiKey && (
        <div className="space-y-2">
          <label className="text-sm font-medium">API Key</label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                type={showApiKey ? "text" : "password"}
                placeholder="Enter API key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="pr-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                onClick={() => setShowApiKey(!showApiKey)}
                tabIndex={-1}
              >
                {showApiKey ? (
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" />
                )}
              </Button>
            </div>
            <Button
              onClick={handleSaveApiKey}
              disabled={isSaving || apiKey === ""}
              variant="outline"
              size="sm"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </Button>
          </div>
        </div>
      )}

      {/* Test Result */}
      {testResult && (
        <div
          className={`text-sm p-2 rounded ${
            testResult.success
              ? "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400"
              : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400"
          }`}
        >
          {testResult.success
            ? `Connection successful!${testResult.latency ? ` (${testResult.latency}ms)` : ""}`
            : testResult.error || "Connection failed"}
        </div>
      )}

      {/* Anthropic-specific info message */}
      {provider.id === 'anthropic' && (
        <div className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/20 dark:text-amber-400 p-2 rounded">
          <strong>Note:</strong> Direct Anthropic API requires special implementation.
          For working Claude access, use{" "}
          <strong className="underline">OpenRouter</strong>
          {" or "}
          <strong className="underline">Vercel AI Gateway</strong>
          {" instead (both in the AI Gateway tab)."}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => onConfigure(provider)}
        >
          Configure
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={handleTestConnection}
          disabled={provider.requiresApiKey && !apiKey}
        >
          {isTesting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Testing...
            </>
          ) : (
            "Test Connection"
          )}
        </Button>
        {!isDefault && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onSetDefault(provider.id)}
            title="Set as default"
          >
            <Check className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Refresh Models Button - Only for Ollama */}
      {provider.id === "ollama" && (
        <div className="pt-2 border-t">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => {
              if (onRefreshOllamaModels) {
                setIsRefreshing(true);
                onRefreshOllamaModels().finally(() => {
                  setIsRefreshing(false);
                });
              }
            }}
            disabled={isRefreshing}
          >
            {isRefreshing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Discovering...
              </>
            ) : (
              "Refresh Models"
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

export function AISettingsTab() {
  const {
    config,
    providersWithKeyStatus,
    providersWithModels,
    loadProvidersAndModels,
    loadProvidersWithKeyStatus,
    loadAllApiKeys,
    saveProviderConfig,
    discoverOllamaModels,
    reactivateProvider,
  } = useLLMStore();

  const [selectedProvider, setSelectedProvider] =
    useState<ProviderWithKeyStatus | null>(null);
  const [providerToDelete, setProviderToDelete] =
    useState<ProviderWithKeyStatus | null>(null);
  const [activeTab, setActiveTab] = useState("gateway");
  const [selectedModel, setSelectedModel] = useState("");
  const [refreshMessage, setRefreshMessage] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Track if we've already attempted reactivation to prevent infinite loops
  const [hasAttemptedReactivation, setHasAttemptedReactivation] = useState(false);

  useEffect(() => {
    const initializeProviders = async () => {
      await loadProvidersAndModels();
      await loadProvidersWithKeyStatus();
      await loadAllApiKeys(); // Load all API keys into cache on mount

      // Ensure Anthropic provider is active (only once on mount)
      if (!hasAttemptedReactivation) {
        const anthropicProvider = providersWithKeyStatus.find(p => p.id === 'anthropic');
        if (!anthropicProvider) {
          try {
            await reactivateProvider('anthropic');
            console.log('[AISettings] Reactivated Anthropic provider');
          } catch (error) {
            console.warn('[AISettings] Failed to reactivate Anthropic:', error);
          }
        }
        setHasAttemptedReactivation(true);
      }
    };

    initializeProviders();
  }, [loadProvidersAndModels, loadProvidersWithKeyStatus, loadAllApiKeys]); // Removed problematic dependencies

  // Filter providers by category
  const gatewayProviders = providersWithKeyStatus.filter((p) =>
    AI_GATEWAY_PROVIDERS.includes(p.id)
  );
  const aiProviders = providersWithKeyStatus.filter((p) =>
    AI_PROVIDERS.includes(p.id)
  );
  const localProviders = providersWithKeyStatus.filter((p) =>
    LOCAL_PROVIDERS.includes(p.id)
  );

  const currentProviders =
    activeTab === "gateway"
      ? gatewayProviders
      : activeTab === "providers"
        ? aiProviders
        : localProviders;

  // Generate options for the default model select
  const modelOptions = providersWithModels.flatMap((provider) =>
    provider.models.map((model) => ({
      value: model.modelId,
      label: `${provider.name} - ${model.displayName}`,
    }))
  );

  const handleSetDefault = (providerId: string) => {
    const provider = providersWithModels.find((p) => p.id === providerId);
    if (provider && provider.models.length > 0) {
      saveProviderConfig(providerId, provider.models[0].modelId);
    }
  };

  const handleConfigure = (provider: ProviderWithKeyStatus) => {
    setSelectedProvider(provider);
    const providerWithModels = providersWithModels.find(
      (p) => p.id === provider.id
    );
    if (providerWithModels && providerWithModels.models.length > 0) {
      setSelectedModel(providerWithModels.models[0].modelId);
    }
  };

  const handleEdit = (provider: ProviderWithKeyStatus) => {
    setSelectedProvider(provider);
  };

  const handleDelete = (provider: ProviderWithKeyStatus) => {
    setProviderToDelete(provider);
  };

  const confirmDelete = () => {
    if (providerToDelete) {
      // Implement delete logic
      setProviderToDelete(null);
    }
  };

  const handleModelSelect = (modelId: string) => {
    if (config) {
      saveProviderConfig(config.providerId, modelId);
    }
  };

  const handleConfigureModelSelect = (modelId: string) => {
    if (selectedProvider) {
      saveProviderConfig(selectedProvider.id, modelId);
      setSelectedProvider(null);
    }
  };

  const handleRefreshOllamaModels = async () => {
    try {
      const addedCount = await discoverOllamaModels();
      if (addedCount > 0) {
        setRefreshMessage({
          type: "success",
          message: `Successfully discovered ${addedCount} new model(s)`,
        });
      } else {
        setRefreshMessage({
          type: "success",
          message: "Models are already up to date. Check the Configure section to see your available models.",
        });
      }
      // Clear message after 5 seconds
      setTimeout(() => setRefreshMessage(null), 5000);
    } catch (error) {
      console.error("[AISettings] Ollama model discovery failed:", error);
      // Extract the actual error message from the backend
      let errorMsg = "Failed to discover models";
      if (error instanceof Error) {
        errorMsg = error.message;
      } else if (typeof error === "string") {
        errorMsg = error;
      }
      setRefreshMessage({
        type: "error",
        message: errorMsg,
      });
      // Clear message after 5 seconds
      setTimeout(() => setRefreshMessage(null), 5000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Default Model Selection */}
      <SettingsSection
        title="Default Model"
        description="Select the default AI model to use across the application"
      >
        <div className="max-w-sm">
          <Select
            value={config?.modelId || ""}
            onValueChange={handleModelSelect}
            options={modelOptions}
            placeholder="Select a model"
          />
        </div>
      </SettingsSection>

      {/* AI Providers Tabs */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">AI Providers</h2>
          <p className="text-sm text-muted-foreground">
            Manage your AI provider configurations
          </p>
        </div>

        {/* Provider Category Tabs */}
        <div className="border-b border-border">
          <div className="flex gap-4">
            <button
              type="button"
              className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "gateway"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setActiveTab("gateway")}
            >
              AI Gateway
            </button>
            <button
              type="button"
              className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "providers"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setActiveTab("providers")}
            >
              AI Providers
            </button>
            <button
              type="button"
              className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "local"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setActiveTab("local")}
            >
              Local
            </button>
          </div>
        </div>

        {/* Provider Cards Grid */}
        <div className="grid gap-4 sm:grid-cols-2">
          {currentProviders.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              isDefault={config?.providerId === provider.id}
              onSetDefault={handleSetDefault}
              onConfigure={handleConfigure}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onRefreshOllamaModels={
                provider.id === "ollama" ? handleRefreshOllamaModels : undefined
              }
            />
          ))}
        </div>

        {/* Refresh Message */}
        {refreshMessage && (
          <div
            className={`text-sm p-3 rounded ${
              refreshMessage.type === "success"
                ? "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400"
                : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400"
            }`}
          >
            {refreshMessage.message}
          </div>
        )}

        {currentProviders.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            No providers found in this category.
          </div>
        )}
      </div>

      {/* Configure Dialog */}
      {selectedProvider && (
        <Dialog
          open={!!selectedProvider}
          onOpenChange={(open) => !open && setSelectedProvider(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Configure {selectedProvider.name}</DialogTitle>
              <DialogDescription>
                Select the model to use with {selectedProvider.name}
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Select
                value={selectedModel}
                onValueChange={handleConfigureModelSelect}
                options={
                  providersWithModels
                    .find((p) => p.id === selectedProvider.id)
                    ?.models.map((model) => ({
                      value: model.modelId,
                      label: model.displayName,
                    })) || []
                }
                placeholder="Select a model"
              />
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={!!providerToDelete}
        onOpenChange={(open) => !open && setProviderToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Provider</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{providerToDelete?.name}"? This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
