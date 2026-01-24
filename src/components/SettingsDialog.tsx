import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AddCustomModelDialog } from "@/components/settings/AddCustomModelDialog";
import { AISettings } from "@/components/settings/AISettings";
import { CacheManagement } from "@/components/settings/CacheManagement";
import { PrivacySettings } from "@/components/settings/PrivacySettings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEFAULT_MODEL, DEFAULT_PROVIDER } from "@/lib/models";
import { useLLMStore } from "@/stores/llm";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string | null;
}

export function SettingsDialog({
  open,
  onOpenChange,
  workspaceId,
}: SettingsDialogProps) {
  const llmConfig = useLLMStore((state) => state.config);
  const providersWithModels = useLLMStore((state) => state.providersWithModels);
  const isLoadingProviders = useLLMStore((state) => state.isLoadingProviders);
  const isLoading = useLLMStore((state) => state.isLoading);
  const isLoadingApiKey = useLLMStore((state) => state.isLoadingApiKey);
  const setLLMConfig = useLLMStore((state) => state.setConfig);
  const saveApiKey = useLLMStore((state) => state.saveApiKey);
  const loadProvidersAndModels = useLLMStore(
    (state) => state.loadProvidersAndModels
  );
  const addCustomModel = useLLMStore((state) => state.addCustomModel);
  const saveProviderConfig = useLLMStore((state) => state.saveProviderConfig);

  // Selected provider and model
  const [selectedProvider, setSelectedProvider] = useState(
    llmConfig?.provider_id ?? DEFAULT_PROVIDER
  );
  const [selectedModel, setSelectedModel] = useState(
    llmConfig?.model_id ?? DEFAULT_MODEL
  );

  // Add custom model dialog state
  const [showAddCustomModelDialog, setShowAddCustomModelDialog] =
    useState(false);

  // Privacy settings state
  const [useCloudLLM, setUseCloudLLM] = useState(true);
  const [explanationVerbosity, setExplanationVerbosity] = useState<
    "concise" | "balanced" | "detailed"
  >("balanced");

  // Load providers when dialog opens
  useEffect(() => {
    if (open && providersWithModels.length === 0) {
      loadProvidersAndModels();
    }
  }, [open, providersWithModels.length, loadProvidersAndModels]);

  // Sync selected provider/model when llmConfig changes (handles async load timing)
  useEffect(() => {
    if (llmConfig?.provider_id) {
      setSelectedProvider(llmConfig.provider_id);
    }
    if (llmConfig?.model_id) {
      setSelectedModel(llmConfig.model_id);
    }
  }, [llmConfig?.provider_id, llmConfig?.model_id]);

  const apiKey = llmConfig?.api_key ?? "";

  // Get provider name for display
  const getProviderName = (providerId: string) => {
    const provider = providersWithModels.find((p) => p.id === providerId);
    return provider?.name || providerId;
  };

  // Log when dialog opens to debug state
  useEffect(() => {
    if (open) {
      console.log("[SettingsDialog] Dialog opened");
      console.log("[SettingsDialog] isLoading:", isLoading);
      console.log("[SettingsDialog] llmConfig:", llmConfig);
      console.log(
        "[SettingsDialog] API key value:",
        apiKey ? `<${apiKey.length} chars>` : "<empty>"
      );
    }
  }, [open, isLoading, llmConfig, apiKey]);

  const handleApiKeyChange = async (newApiKey: string) => {
    // Optimistic UI: update state immediately
    setLLMConfig({ api_key: newApiKey });

    // Show success message immediately
    if (newApiKey) {
      toast.success("API key saved successfully");
    } else {
      toast.success("API key removed");
    }

    // Save to Stronghold in background (non-blocking)
    saveApiKey(newApiKey).catch((error) => {
      console.error("Failed to save API key:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to save API key"
      );
    });
  };

  const handleProviderChange = async (newProviderId: string) => {
    setSelectedProvider(newProviderId);
    // When provider changes, clear the model selection
    setSelectedModel("");
  };

  const handleModelChange = async (newModelId: string) => {
    const previousModel = selectedModel;
    setSelectedModel(newModelId);

    // Optimistic UI: show success immediately
    toast.success("Model preference saved");

    // Save to backend in background (non-blocking)
    saveProviderConfig(selectedProvider, newModelId).catch((error) => {
      console.error("Failed to save model:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to save model"
      );
      // Revert state on error
      setSelectedProvider(selectedProvider);
      setSelectedModel(previousModel);
    });
  };

  const handleAddCustomModel = async (modelId: string, displayName: string) => {
    try {
      await addCustomModel(selectedProvider, modelId, displayName);
      toast.success(`Custom model "${displayName}" added successfully`);
    } catch (error) {
      console.error("Failed to add custom model:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to add custom model"
      );
    }
  };

  const handleUseCloudLLMChange = async (enabled: boolean) => {
    setUseCloudLLM(enabled);
    try {
      await invoke("update_app_settings", {
        settings: {
          use_cloud_llm: enabled,
          explanation_verbosity: explanationVerbosity,
        },
      });
    } catch (error) {
      console.error("Failed to save cloud LLM setting:", error);
    }
  };

  const handleExplanationVerbosityChange = async (
    verbosity: "concise" | "balanced" | "detailed"
  ) => {
    setExplanationVerbosity(verbosity);
    try {
      await invoke("update_app_settings", {
        settings: {
          use_cloud_llm: useCloudLLM,
          explanation_verbosity: verbosity,
        },
      });
    } catch (error) {
      console.error("Failed to save verbosity setting:", error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Configure AI provider, privacy preferences, and cache management
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="ai-provider" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="ai-provider">AI Provider</TabsTrigger>
            <TabsTrigger value="privacy">Privacy</TabsTrigger>
            <TabsTrigger value="cache">Cache</TabsTrigger>
          </TabsList>

          <TabsContent value="ai-provider" className="space-y-4 pt-4">
            {isLoadingProviders ? (
              <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                Loading providers...
              </div>
            ) : (
              <AISettings
                providers={providersWithModels}
                selectedProvider={selectedProvider}
                selectedModel={selectedModel}
                apiKey={apiKey}
                isLoadingApiKey={isLoadingApiKey}
                onProviderChange={handleProviderChange}
                onModelChange={handleModelChange}
                onApiKeyChange={handleApiKeyChange}
                onAddCustomModel={() => setShowAddCustomModelDialog(true)}
              />
            )}
          </TabsContent>

          <TabsContent value="privacy" className="space-y-4 pt-4">
            <PrivacySettings
              useCloudLLM={useCloudLLM}
              explanationVerbosity={explanationVerbosity}
              onUseCloudLLMChange={handleUseCloudLLMChange}
              onExplanationVerbosityChange={handleExplanationVerbosityChange}
            />
          </TabsContent>

          <TabsContent value="cache" className="space-y-4 pt-4">
            <CacheManagement workspaceId={workspaceId} />
          </TabsContent>
        </Tabs>

        {/* Add Custom Model Dialog */}
        <AddCustomModelDialog
          open={showAddCustomModelDialog}
          onOpenChange={setShowAddCustomModelDialog}
          providerId={selectedProvider}
          providerName={getProviderName(selectedProvider)}
          onAdd={handleAddCustomModel}
        />
      </DialogContent>
    </Dialog>
  );
}
