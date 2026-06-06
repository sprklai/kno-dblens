import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Settings } from "@/lib/tauri/settings/types";

import { SettingRow } from "@/components/setting-row";
import { SettingsSection } from "@/components/settings-section";
import { Switch } from "@/components/ui/switch";
import { useSettings } from "@/stores/settings";

interface AdvancedSettingsTabProps {
  // Add props as needed
}

export function AdvancedSettingsTab(_props: AdvancedSettingsTabProps) {
  const { t } = useTranslation(["settings", "common"]);
  const { settings, updateSettings, isLoading } = useSettings();

  // Local state for inputs (updated on change, debounced save)
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(4096);
  const [timeout, setTimeout] = useState(30);
  const [cacheDuration, setCacheDuration] = useState(24);
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [enableCaching, setEnableCaching] = useState(true);
  const [streamResponses, setStreamResponses] = useState(true);
  const [debugMode, setDebugMode] = useState(false);

  // Load settings from store
  useEffect(() => {
    if (settings) {
      setTemperature(settings.temperature);
      setMaxTokens(settings.maxTokens);
      setTimeout(settings.timeout);
      setEnableCaching(settings.enableCaching);
      setStreamResponses(settings.streamResponses);
      setDebugMode(settings.debugMode);
      setCustomBaseUrl(settings.customBaseUrl ?? "");
    }
  }, [settings]);

  // Handle save with debounce for text inputs
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (settings && !isLoading) {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises
        updateSettings({
          temperature,
          maxTokens,
          timeout,
          enableCaching,
          streamResponses,
          debugMode,
          customBaseUrl: customBaseUrl || null,
        });
      }
    }, 500);
    return () => window.clearTimeout(timeoutId);
  }, [
    temperature,
    maxTokens,
    timeout,
    customBaseUrl,
    enableCaching,
    streamResponses,
    debugMode,
    settings,
    isLoading,
    updateSettings,
  ]);

  // Immediate save for toggles
  const handleToggleChange = (key: keyof Settings, value: boolean) => {
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    updateSettings({ [key]: value });
  };

  if (isLoading) {
    return (
      <div className="p-4 text-muted-foreground">
        {t("states.loading", { ns: "common" })}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Caching Settings */}
      <SettingsSection
        title={t("advanced.caching.title")}
        description={t("advanced.caching.description")}
      >
        <div className="space-y-4">
          <SettingRow
            label={t("advanced.caching.enable")}
            description={t("advanced.caching.enableDescription")}
          >
            <Switch
              checked={enableCaching}
              onCheckedChange={(checked) => {
                setEnableCaching(checked);
                handleToggleChange("enableCaching", checked);
              }}
            />
          </SettingRow>

          <SettingRow
            label={t("advanced.caching.duration")}
            description={t("advanced.caching.durationDescription")}
          >
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={cacheDuration}
                onChange={(e) => setCacheDuration(Number(e.target.value))}
                min={1}
                max={168}
                className="w-20 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <span className="text-sm text-muted-foreground">
                {t("advanced.caching.hours")}
              </span>
            </div>
          </SettingRow>
        </div>
      </SettingsSection>

      {/* Request Settings */}
      <SettingsSection
        title={t("advanced.request.title")}
        description={t("advanced.request.description")}
      >
        <div className="space-y-4">
          <SettingRow
            label={t("advanced.request.temperature")}
            description={t("advanced.request.temperatureDescription")}
          >
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                min={0}
                max={1}
                step={0.1}
                className="w-20 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </SettingRow>

          <SettingRow
            label={t("advanced.request.maxTokens")}
            description={t("advanced.request.maxTokensDescription")}
          >
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={maxTokens}
                onChange={(e) => setMaxTokens(Number(e.target.value))}
                min={256}
                max={32768}
                step={256}
                className="w-28 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </SettingRow>

          <SettingRow
            label={t("advanced.request.timeout")}
            description={t("advanced.request.timeoutDescription")}
          >
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={timeout}
                onChange={(e) => setTimeout(Number(e.target.value))}
                min={5}
                max={300}
                className="w-20 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <span className="text-sm text-muted-foreground">
                {t("advanced.request.seconds")}
              </span>
            </div>
          </SettingRow>
        </div>
      </SettingsSection>

      {/* Advanced Options */}
      <SettingsSection
        title={t("advanced.options.title")}
        description={t("advanced.options.description")}
      >
        <div className="space-y-4">
          <SettingRow
            label={t("advanced.options.streamResponses")}
            description={t("advanced.options.streamResponsesDescription")}
          >
            <Switch
              checked={streamResponses}
              onCheckedChange={(checked) => {
                setStreamResponses(checked);
                handleToggleChange("streamResponses", checked);
              }}
            />
          </SettingRow>

          <SettingRow
            label={t("advanced.options.debugMode")}
            description={t("advanced.options.debugModeDescription")}
          >
            <Switch
              checked={debugMode}
              onCheckedChange={(checked) => {
                setDebugMode(checked);
                handleToggleChange("debugMode", checked);
              }}
            />
          </SettingRow>

          <SettingRow
            label={t("advanced.options.customBaseUrl")}
            description={t("advanced.options.customBaseUrlDescription")}
          >
            <input
              type="text"
              value={customBaseUrl}
              onChange={(e) => setCustomBaseUrl(e.target.value)}
              placeholder="https://api.example.com"
              className="w-64 rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </SettingRow>
        </div>
      </SettingsSection>
    </div>
  );
}
