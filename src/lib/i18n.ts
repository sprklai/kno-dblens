import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import chatEn from "../locales/en/chat.json";
// Import English translations
import commonEn from "../locales/en/common.json";
import connectionEn from "../locales/en/connection.json";
import errorsEn from "../locales/en/errors.json";
import onboardingEn from "../locales/en/onboarding.json";
import queryEn from "../locales/en/query.json";
import schemaEn from "../locales/en/schema.json";
import settingsEn from "../locales/en/settings.json";
import workspaceEn from "../locales/en/workspace.json";
import chatEs from "../locales/es/chat.json";
// Import Spanish translations
import commonEs from "../locales/es/common.json";
import connectionEs from "../locales/es/connection.json";
import errorsEs from "../locales/es/errors.json";
import onboardingEs from "../locales/es/onboarding.json";
import queryEs from "../locales/es/query.json";
import schemaEs from "../locales/es/schema.json";
import settingsEs from "../locales/es/settings.json";
import workspaceEs from "../locales/es/workspace.json";

// Type definitions for supported languages and namespaces
export const SUPPORTED_LANGUAGES = ["en", "es"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const NAMESPACES = [
  "common",
  "connection",
  "workspace",
  "onboarding",
  "settings",
  "schema",
  "query",
  "chat",
  "errors",
] as const;
export type Namespace = (typeof NAMESPACES)[number];

export const DEFAULT_NAMESPACE: Namespace = "common";
export const FALLBACK_LANGUAGE: SupportedLanguage = "en";

// Language metadata for UI display
export const LANGUAGE_METADATA: Record<
  SupportedLanguage,
  { name: string; nativeName: string; dir: "ltr" | "rtl" }
> = {
  en: { name: "English", nativeName: "English", dir: "ltr" },
  es: { name: "Spanish", nativeName: "Español", dir: "ltr" },
};

// Resource bundles
const resources = {
  en: {
    common: commonEn,
    connection: connectionEn,
    workspace: workspaceEn,
    onboarding: onboardingEn,
    settings: settingsEn,
    schema: schemaEn,
    query: queryEn,
    chat: chatEn,
    errors: errorsEn,
  },
  es: {
    common: commonEs,
    connection: connectionEs,
    workspace: workspaceEs,
    onboarding: onboardingEs,
    settings: settingsEs,
    schema: schemaEs,
    query: queryEs,
    chat: chatEs,
    errors: errorsEs,
  },
};

// Initialize i18n
i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: FALLBACK_LANGUAGE,
    defaultNS: DEFAULT_NAMESPACE,
    ns: NAMESPACES as unknown as string[],

    // Language detection order
    detection: {
      order: ["localStorage", "navigator", "htmlTag"],
      lookupLocalStorage: "kno-language",
      caches: ["localStorage"],
    },

    // Interpolation options
    interpolation: {
      escapeValue: false, // React already escapes by default
    },

    // React options
    react: {
      useSuspense: true,
    },
  });

// Handle language change for RTL support
i18n.on("languageChanged", (lng) => {
  const langMeta = LANGUAGE_METADATA[lng as SupportedLanguage];
  if (langMeta) {
    document.documentElement.dir = langMeta.dir;
    document.documentElement.lang = lng;
  }
});

export default i18n;

// Helper to change language
export const changeLanguage = async (
  lang: SupportedLanguage
): Promise<void> => {
  await i18n.changeLanguage(lang);
};

// Helper to get current language
export const getCurrentLanguage = (): SupportedLanguage => {
  return (i18n.language as SupportedLanguage) || FALLBACK_LANGUAGE;
};
