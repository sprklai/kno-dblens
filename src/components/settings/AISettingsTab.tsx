import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { ProviderModelSelector } from "@/components/ai-elements/provider-model-selector";
import { SettingRow } from "@/components/setting-row";
import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLLMStore } from "@/stores/llm";

export function AISettingsTab() {
  const {
    config,
    providersWithModels,
    saveApiKey,
    saveProviderConfig,
    isLoadingApiKey,
  } = useLLMStore();

  const [localApiKey, setLocalApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Load API key when config changes
  useEffect(() => {
    if (config?.apiKey) {
      setLocalApiKey(config.apiKey);
    }
  }, [config?.apiKey]);

  const handleSaveApiKey = async () => {
    if (!config) return;

    setIsSaving(true);
    try {
      await saveApiKey(localApiKey);
    } finally {
      setIsSaving(false);
    }
  };

  const handleProviderChange = (providerId: string) => {
    if (!config) return;
    saveProviderConfig(providerId, config.modelId);
  };

  const handleModelChange = (modelId: string) => {
    if (!config) return;
    saveProviderConfig(config.providerId, modelId);
  };

  if (!config) {
    return (
      <div className="flex items-center justify-center p-12">
        <p className="text-muted-foreground">Loading AI configuration...</p>
      </div>
    );
  }

  const providerName =
    providersWithModels.find((p) => p.id === config.providerId)?.name ||
    config.providerId;

  return (
    <div className="space-y-6">
      {/* Provider & Model Selection */}
      <SettingsSection
        title="AI Provider & Model"
        description="Configure your AI provider and model selection"
      >
        <SettingRow
          label="Provider & Model"
          description="Select the AI provider and model to use for explanations"
        >
          <div className="w-full max-w-sm">
            <ProviderModelSelector
              providers={providersWithModels}
              selectedProvider={config.providerId}
              selectedModel={config.modelId}
              onProviderChange={handleProviderChange}
              onModelChange={handleModelChange}
              disabled={isLoadingApiKey || isSaving}
            />
          </div>
        </SettingRow>
      </SettingsSection>

      {/* API Key Configuration */}
      <SettingsSection
        title="API Key"
        description={`Your ${providerName} API key (stored securely in OS keychain)`}
      >
        <SettingRow
          label="API Key"
          description={`Enter your ${providerName} API key`}
          htmlFor="api-key"
        >
          <div className="flex w-full max-w-sm flex-col gap-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="api-key"
                  type={showApiKey ? "text" : "password"}
                  placeholder={
                    isLoadingApiKey ? "Loading API key..." : "Enter API key"
                  }
                  value={localApiKey}
                  onChange={(e) => setLocalApiKey(e.target.value)}
                  disabled={isLoadingApiKey}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                  onClick={() => setShowApiKey(!showApiKey)}
                  tabIndex={-1}
                  disabled={isLoadingApiKey}
                >
                  {isLoadingApiKey ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  ) : showApiKey ? (
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </div>
              <Button
                onClick={handleSaveApiKey}
                disabled={isLoadingApiKey || isSaving || localApiKey === config.apiKey}
                variant="outline"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save"
                )}
              </Button>
            </div>
          </div>
        </SettingRow>
      </SettingsSection>
    </div>
  );
}
