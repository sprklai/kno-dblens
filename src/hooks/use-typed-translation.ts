import { useTranslation } from "react-i18next";

import type { Namespace } from "@/lib/i18n";

/**
 * Type-safe wrapper around useTranslation hook.
 *
 * Provides auto-complete for translation keys and type checking
 * for interpolation variables.
 *
 * @example
 * ```tsx
 * // Single namespace
 * const { t } = useTypedTranslation('connection');
 * t('form.host'); // Type-safe key
 *
 * // Multiple namespaces
 * const { t } = useTypedTranslation(['connection', 'common']);
 * t('connection:form.host');
 * t('common:buttons.save');
 *
 * // Default namespace (common)
 * const { t } = useTypedTranslation();
 * t('buttons.save');
 * ```
 */
export function useTypedTranslation<N extends Namespace | Namespace[]>(ns?: N) {
  return useTranslation(ns);
}

/**
 * Hook specifically for common translations.
 * Shorthand for useTypedTranslation('common').
 */
export function useCommonTranslation() {
  return useTypedTranslation("common");
}

/**
 * Hook specifically for connection-related translations.
 * Includes common namespace for shared elements.
 */
export function useConnectionTranslation() {
  return useTypedTranslation(["connection", "common"]);
}

/**
 * Hook specifically for workspace-related translations.
 * Includes common namespace for shared elements.
 */
export function useWorkspaceTranslation() {
  return useTypedTranslation(["workspace", "common"]);
}

/**
 * Hook specifically for onboarding-related translations.
 * Includes common namespace for shared elements.
 */
export function useOnboardingTranslation() {
  return useTypedTranslation(["onboarding", "common"]);
}

/**
 * Hook specifically for settings-related translations.
 * Includes common namespace for shared elements.
 */
export function useSettingsTranslation() {
  return useTypedTranslation(["settings", "common"]);
}

/**
 * Hook specifically for schema-related translations.
 * Includes common namespace for shared elements.
 */
export function useSchemaTranslation() {
  return useTypedTranslation(["schema", "common"]);
}

/**
 * Hook specifically for query-related translations.
 * Includes common namespace for shared elements.
 */
export function useQueryTranslation() {
  return useTypedTranslation(["query", "common"]);
}

/**
 * Hook specifically for chat-related translations.
 * Includes common namespace for shared elements.
 */
export function useChatTranslation() {
  return useTypedTranslation(["chat", "common"]);
}

/**
 * Hook specifically for error translations.
 * Used for translating backend error codes.
 */
export function useErrorTranslation() {
  return useTypedTranslation("errors");
}

// Re-export i18n utilities for convenience
export { Trans, Translation } from "react-i18next";
export {
  changeLanguage,
  getCurrentLanguage,
  LANGUAGE_METADATA,
  SUPPORTED_LANGUAGES,
} from "@/lib/i18n";
