import { invoke } from "@tauri-apps/api/core";
import { Loader2, CheckCircle2, XCircle, Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";

import { SettingRow } from "@/components/setting-row";
import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { AVAILABLE_MODELS } from "@/lib/models";

interface VercelAISettingsProps {
  apiKey: string;
  selectedModel: string;
  isLoadingApiKey?: boolean;
  onApiKeyChange: (apiKey: string) => void;
  onModelChange: (model: string) => void;
}

interface TestResult {
  success: boolean;
  message: string;
}

export function VercelAISettings({
  apiKey,
  selectedModel,
  isLoadingApiKey = false,
  onApiKeyChange,
  onModelChange,
}: VercelAISettingsProps) {
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [localApiKey, setLocalApiKey] = useState(apiKey);
  const [showApiKey, setShowApiKey] = useState(false);

  // Sync localApiKey with apiKey prop when dialog reopens
  useEffect(() => {
    setLocalApiKey(apiKey);
  }, [apiKey]);

  const handleTestConnection = async () => {
    if (!localApiKey.trim()) {
      setTestResult({
        success: false,
        message: "Please enter an API key",
      });
      return;
    }

    setIsTestingConnection(true);
    setTestResult(null);

    try {
      const result = await invoke<TestResult>("test_llm_provider_command", {
        config: {
          api_key: localApiKey,
          model: selectedModel,
        },
      });
      setTestResult(result);
    } catch (error) {
      console.error("Connection test error:", error);
      setTestResult({
        success: false,
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleSaveApiKey = () => {
    onApiKeyChange(localApiKey);
  };

  return (
    <SettingsSection
      title="AI Provider"
      description="Configure Vercel AI Gateway for AI-powered explanations"
    >
      <SettingRow
        label="API Key"
        description="Your Vercel AI Gateway API key (stored securely in OS keychain)"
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
              disabled={isLoadingApiKey || localApiKey === apiKey}
              variant="outline"
            >
              Save
            </Button>
          </div>
          {testResult && (
            <div
              className={`flex items-center gap-2 text-sm ${
                testResult.success ? "text-green-600" : "text-red-600"
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>
      </SettingRow>

      <SettingRow
        label="Model"
        description="Select the AI model to use for explanations"
        htmlFor="model-select"
      >
        <Select
          value={selectedModel}
          onValueChange={onModelChange}
          options={AVAILABLE_MODELS}
          placeholder="Select a model"
          className="w-full max-w-sm"
        />
      </SettingRow>

      <SettingRow
        label="Test Connection"
        description="Verify that your API key and model selection are working"
      >
        <Button
          onClick={handleTestConnection}
          disabled={
            isTestingConnection || isLoadingApiKey || !localApiKey.trim()
          }
          variant="outline"
        >
          {isTestingConnection ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Testing...
            </>
          ) : (
            "Test Connection"
          )}
        </Button>
      </SettingRow>
    </SettingsSection>
  );
}
