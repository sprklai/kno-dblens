import { useState } from "react";

import { SettingRow } from "@/components/setting-row";
import { SettingsSection } from "@/components/settings-section";
import { Switch } from "@/components/ui/switch";

interface AdvancedSettingsTabProps {
  // Add props as needed
}

export function AdvancedSettingsTab(_props: AdvancedSettingsTabProps) {
  const [enableCaching, setEnableCaching] = useState(true);
  const [streamResponses, setStreamResponses] = useState(true);
  const [debugMode, setDebugMode] = useState(false);

  return (
    <div className="space-y-6">
      {/* Caching Settings */}
      <SettingsSection
        title="Caching"
        description="Configure AI response caching to reduce API calls and improve performance"
      >
        <div className="space-y-4">
          <SettingRow
            label="Enable Caching"
            description="Cache AI responses to avoid redundant API calls"
          >
            <Switch
              checked={enableCaching}
              onCheckedChange={setEnableCaching}
            />
          </SettingRow>

          <SettingRow
            label="Cache Duration"
            description="How long to cache responses (in hours)"
          >
            <div className="flex items-center gap-2">
              <input
                type="number"
                defaultValue={24}
                min={1}
                max={168}
                className="w-20 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <span className="text-sm text-muted-foreground">hours</span>
            </div>
          </SettingRow>
        </div>
      </SettingsSection>

      {/* Request Settings */}
      <SettingsSection
        title="Request Settings"
        description="Configure AI request parameters and behavior"
      >
        <div className="space-y-4">
          <SettingRow
            label="Temperature"
            description="Controls randomness in responses (0.0 - 1.0)"
          >
            <div className="flex items-center gap-2">
              <input
                type="number"
                defaultValue={0.7}
                min={0}
                max={1}
                step={0.1}
                className="w-20 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </SettingRow>

          <SettingRow
            label="Max Tokens"
            description="Maximum number of tokens in the response"
          >
            <div className="flex items-center gap-2">
              <input
                type="number"
                defaultValue={4096}
                min={256}
                max={32768}
                step={256}
                className="w-28 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </SettingRow>

          <SettingRow label="Timeout" description="Request timeout in seconds">
            <div className="flex items-center gap-2">
              <input
                type="number"
                defaultValue={30}
                min={5}
                max={300}
                className="w-20 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <span className="text-sm text-muted-foreground">seconds</span>
            </div>
          </SettingRow>
        </div>
      </SettingsSection>

      {/* Advanced Options */}
      <SettingsSection
        title="Advanced Options"
        description="Additional configuration options for power users"
      >
        <div className="space-y-4">
          <SettingRow
            label="Stream Responses"
            description="Enable streaming for real-time response generation"
          >
            <Switch
              checked={streamResponses}
              onCheckedChange={setStreamResponses}
            />
          </SettingRow>

          <SettingRow
            label="Debug Mode"
            description="Enable detailed logging for AI requests and responses"
          >
            <Switch checked={debugMode} onCheckedChange={setDebugMode} />
          </SettingRow>

          <SettingRow
            label="Custom Base URL"
            description="Use a custom base URL for API requests (overrides provider default)"
          >
            <input
              type="text"
              placeholder="https://api.example.com"
              className="w-64 rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </SettingRow>
        </div>
      </SettingsSection>
    </div>
  );
}
