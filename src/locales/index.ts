// Re-export all translation resources
export { default as commonEn } from "./en/common.json";
export { default as connectionEn } from "./en/connection.json";
export { default as workspaceEn } from "./en/workspace.json";
export { default as onboardingEn } from "./en/onboarding.json";
export { default as settingsEn } from "./en/settings.json";
export { default as schemaEn } from "./en/schema.json";
export { default as queryEn } from "./en/query.json";
export { default as chatEn } from "./en/chat.json";
export { default as errorsEn } from "./en/errors.json";

export { default as commonEs } from "./es/common.json";
export { default as connectionEs } from "./es/connection.json";
export { default as workspaceEs } from "./es/workspace.json";
export { default as onboardingEs } from "./es/onboarding.json";
export { default as settingsEs } from "./es/settings.json";
export { default as schemaEs } from "./es/schema.json";
export { default as queryEs } from "./es/query.json";
export { default as chatEs } from "./es/chat.json";
export { default as errorsEs } from "./es/errors.json";

// Re-export types and utilities from i18n config
export {
  SUPPORTED_LANGUAGES,
  NAMESPACES,
  DEFAULT_NAMESPACE,
  FALLBACK_LANGUAGE,
  LANGUAGE_METADATA,
  changeLanguage,
  getCurrentLanguage,
  type SupportedLanguage,
  type Namespace,
} from "../lib/i18n";
