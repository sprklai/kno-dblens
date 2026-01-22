import { invoke } from "@tauri-apps/api/core";
import { useState, useEffect } from "react";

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

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string | null;
}

interface LLMProviderConfig {
  api_key: string;
  model: string;
}

interface AppSettings {
  use_cloud_llm: boolean;
  explanation_verbosity: "concise" | "balanced" | "detailed";
}

export function SettingsDialog({
  open,
  onOpenChange,
  workspaceId,
}: SettingsDialogProps) {
  const [apiKey, setApiKey] = useState("");
  const [selectedModel, setSelectedModel] = useState(DEFAULT_MODEL);
  const [useCloudLLM, setUseCloudLLM] = useState(true);
  const [explanationVerbosity, setExplanationVerbosity] = useState<
    "concise" | "balanced" | "detailed"
  >("balanced");

  useEffect(() => {
    if (open) {
      loadSettings();
    }
  }, [open]);

  const loadSettings = async () => {
    try {
      const llmConfig = await invoke<LLMProviderConfig>(
        "get_llm_provider_config"
      );
      if (llmConfig) {
        setApiKey(llmConfig.api_key || "");
        setSelectedModel(llmConfig.model || DEFAULT_MODEL);
      }
    } catch (error) {
      console.error("Failed to load LLM config:", error);
    }

    try {
      const appSettings = await invoke<AppSettings>("get_app_settings");
      if (appSettings) {
        setUseCloudLLM(appSettings.use_cloud_llm ?? true);
        setExplanationVerbosity(
          appSettings.explanation_verbosity || "balanced"
        );
      }
    } catch (error) {
      console.error("Failed to load app settings:", error);
    }
  };

  const handleApiKeyChange = async (newApiKey: string) => {
    setApiKey(newApiKey);
    try {
      await invoke("configure_llm_provider_command", {
        config: {
          api_key: newApiKey,
          model: selectedModel,
        },
      });
    } catch (error) {
      console.error("Failed to save API key:", error);
    }
  };

  const handleModelChange = async (newModel: string) => {
    setSelectedModel(newModel);
    try {
      await invoke("configure_llm_provider_command", {
        config: {
          api_key: apiKey,
          model: newModel,
        },
      });
    } catch (error) {
      console.error("Failed to save model:", error);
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
            <VercelAISettings
              apiKey={apiKey}
              selectedModel={selectedModel}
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
