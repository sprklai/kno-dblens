import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { CacheManagement } from "@/components/settings/CacheManagement";
import { PrivacySettings } from "@/components/settings/PrivacySettings";
import { VercelAISettings } from "@/components/settings/VercelAISettings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEFAULT_MODEL } from "@/lib/models";
import { getVercelProvider, useLLMStore } from "@/stores/llm";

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
  const isLoading = useLLMStore((state) => state.isLoading);
  const isLoadingApiKey = useLLMStore((state) => state.isLoadingApiKey);
  const setLLMConfig = useLLMStore((state) => state.setConfig);
  const saveApiKey = useLLMStore((state) => state.saveApiKey);
  const [selectedModel, setSelectedModel] = useState(
    llmConfig?.model ?? DEFAULT_MODEL
  );
  const [useCloudLLM, setUseCloudLLM] = useState(true);
  const [explanationVerbosity, setExplanationVerbosity] = useState<
    "concise" | "balanced" | "detailed"
  >("balanced");

  // Sync selectedModel when llmConfig changes (handles async load timing)
  useEffect(() => {
    if (llmConfig?.model) {
      setSelectedModel(llmConfig.model);
    }
  }, [llmConfig?.model]);

  const apiKey = llmConfig?.api_key ?? "";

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
    setLLMConfig({ api_key: newApiKey, model: selectedModel });

    // Show success message immediately
    if (newApiKey) {
      toast.success("API key saved successfully");
    } else {
      toast.success("API key removed");
    }

    // Save to Stronghold in background (non-blocking)
    saveApiKey(getVercelProvider(), newApiKey).catch((error) => {
      console.error("Failed to save API key:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to save API key"
      );
      // Revert state on error
      setLLMConfig({ api_key: apiKey, model: selectedModel });
    });
  };

  const handleModelChange = async (newModel: string) => {
    const previousModel = selectedModel;
    setSelectedModel(newModel);

    // Optimistic UI: show success immediately
    toast.success("Model preference saved");

    // Save to backend in background (non-blocking)
    invoke("configure_llm_provider_command", {
      model: newModel,
    })
      .then(() => {
        setLLMConfig({ api_key: apiKey, model: newModel });
      })
      .catch((error) => {
        console.error("Failed to save model:", error);
        toast.error(
          error instanceof Error ? error.message : "Failed to save model"
        );
        // Revert state on error
        setSelectedModel(previousModel);
      });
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
            <VercelAISettings
              apiKey={apiKey}
              selectedModel={selectedModel}
              isLoadingApiKey={isLoadingApiKey}
              onApiKeyChange={handleApiKeyChange}
              onModelChange={handleModelChange}
            />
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
      </DialogContent>
    </Dialog>
  );
}
