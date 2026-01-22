import { invoke } from "@tauri-apps/api/core";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";

import { SettingRow } from "@/components/setting-row";
import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface VercelAISettingsProps {
  apiKey: string;
  selectedModel: string;
  onApiKeyChange: (apiKey: string) => void;
  onModelChange: (model: string) => void;
}

interface TestResult {
  success: boolean;
  message: string;
}

const AVAILABLE_MODELS = [
  { value: "openai/gpt-4o", label: "GPT-4o (OpenAI)" },
  { value: "openai/gpt-4", label: "GPT-4 (OpenAI)" },
  { value: "openai/gpt-3.5-turbo", label: "GPT-3.5 Turbo (OpenAI)" },
  {
    value: "anthropic/claude-sonnet-4.5",
    label: "Claude Sonnet 4.5 (Anthropic)",
  },
  {
    value: "anthropic/claude-haiku-4.5",
    label: "Claude Haiku 4.5 (Anthropic)",
  },
  { value: "anthropic/claude-opus-4.5", label: "Claude Opus 4.5 (Anthropic)" },
  { value: "google/gemini-2-flash", label: "Gemini 2 Flash (Google)" },
  { value: "google/gemini-3-flash", label: "Gemini 3 Flash (Google)" },
  { value: "xai/grok-code-fast-1", label: "Grok Code Fast (xAI)" },
];

export function VercelAISettings({
  apiKey,
  selectedModel,
  onApiKeyChange,
  onModelChange,
}: VercelAISettingsProps) {
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [localApiKey, setLocalApiKey] = useState(apiKey);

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
            <Input
              id="api-key"
              type="password"
              placeholder="Enter API key"
              value={localApiKey}
              onChange={(e) => setLocalApiKey(e.target.value)}
              className="flex-1"
            />
            <Button
              onClick={handleSaveApiKey}
              disabled={localApiKey === apiKey}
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
          disabled={isTestingConnection || !localApiKey.trim()}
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
