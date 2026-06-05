import { useTranslation } from "react-i18next";

import type { LogLevel, Theme } from "@/lib/tauri/settings/types";
import type { Settings } from "@/lib/tauri/settings/types";

import { SettingRow } from "@/components/setting-row";
import { SettingsSection } from "@/components/settings-section";
import { LanguageSettingsSection } from "@/components/settings/LanguageSelector";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { LOG_LEVEL_OPTIONS, THEME_OPTIONS } from "@/constants/settings";

interface AppSettingsTabProps {
  theme: Theme;
  settings: Settings;
  isSaving: boolean;
  onUpdateSetting: <K extends keyof Settings>(
    key: K,
    value: Settings[K]
  ) => void;
  onAutostartChange: (enabled: boolean) => void;
  onTrayVisibilityChange: (visible: boolean) => void;
  onNotificationChange: (enabled: boolean) => void;
  autostartEnabled: boolean;
}

export function AppSettingsTab({
  theme,
  settings,
  isSaving,
  onUpdateSetting,
  onAutostartChange,
  onTrayVisibilityChange,
  onNotificationChange,
  autostartEnabled,
}: AppSettingsTabProps) {
  const { t } = useTranslation("settings");

  return (
    <div className="space-y-6">
      {/* Appearance Section */}
      <SettingsSection
        title={t("appearance.title")}
        description={t("appearance.description")}
      >
        <SettingRow
          label={t("appearance.theme")}
          description={t("appearance.themeDescription")}
        >
          <Select
            value={theme}
            onValueChange={(value) => onUpdateSetting("theme", value)}
            options={THEME_OPTIONS}
            disabled={isSaving}
            className="w-full sm:w-40"
          />
        </SettingRow>

        <SettingRow
          label={t("appearance.sidebarExpanded")}
          description={t("appearance.sidebarExpandedDescription")}
          htmlFor="sidebar-expanded"
        >
          <Switch
            id="sidebar-expanded"
            checked={settings.sidebarExpanded}
            onCheckedChange={(checked) =>
              onUpdateSetting("sidebarExpanded", checked)
            }
            disabled={isSaving}
          />
        </SettingRow>
      </SettingsSection>

      {/* Language Section */}
      <LanguageSettingsSection />

      {/* Behavior Section */}
      <SettingsSection
        title={t("behavior.title")}
        description={t("behavior.description")}
      >
        <SettingRow
          label={t("behavior.showInTray")}
          description={t("behavior.showInTrayDescription")}
          htmlFor="show-in-tray"
        >
          <Switch
            id="show-in-tray"
            checked={settings.showInTray}
            onCheckedChange={onTrayVisibilityChange}
            disabled={isSaving}
          />
        </SettingRow>

        <SettingRow
          label={t("behavior.launchAtLogin")}
          description={t("behavior.launchAtLoginDescription")}
          htmlFor="launch-at-login"
        >
          <Switch
            id="launch-at-login"
            checked={autostartEnabled}
            onCheckedChange={onAutostartChange}
            disabled={isSaving}
          />
        </SettingRow>
      </SettingsSection>

      {/* Notifications Section */}
      <SettingsSection
        title={t("notifications.title")}
        description={t("notifications.description")}
      >
        <SettingRow
          label={t("notifications.enableNotifications")}
          description={t("notifications.enableNotificationsDescription")}
          htmlFor="enable-notifications"
        >
          <Switch
            id="enable-notifications"
            checked={settings.enableNotifications}
            onCheckedChange={onNotificationChange}
            disabled={isSaving}
          />
        </SettingRow>
      </SettingsSection>

      {/* Developer Section */}
      <SettingsSection
        title={t("developer.title")}
        description={t("developer.description")}
      >
        <SettingRow
          label={t("developer.enableLogging")}
          description={t("developer.enableLoggingDescription")}
          htmlFor="enable-logging"
        >
          <Switch
            id="enable-logging"
            checked={settings.enableLogging}
            onCheckedChange={(checked) =>
              onUpdateSetting("enableLogging", checked)
            }
            disabled={isSaving}
          />
        </SettingRow>

        <SettingRow
          label={t("developer.logLevel")}
          description={t("developer.logLevelDescription")}
        >
          <Select<LogLevel>
            value={settings.logLevel}
            onValueChange={(value) => onUpdateSetting("logLevel", value)}
            options={LOG_LEVEL_OPTIONS}
            disabled={isSaving || !settings.enableLogging}
            className="w-full sm:w-40"
          />
        </SettingRow>
      </SettingsSection>
    </div>
  );
}
