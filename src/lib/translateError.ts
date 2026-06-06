import {
  type BackendError,
  ErrorCode,
  isBackendError,
  parseBackendError,
} from "@/types/errors";

import i18n from "./i18n";

/**
 * Translate a backend error to a user-friendly localized message.
 *
 * @example
 * ```tsx
 * // From a Tauri command error
 * try {
 *   await invoke('connect_command', { config });
 * } catch (error) {
 *   const message = translateError(error);
 *   toast.error(message);
 * }
 *
 * // From a structured BackendError
 * const error: BackendError = {
 *   code: 'connection.failed',
 *   context: { host: 'localhost', detail: 'Connection refused' }
 * };
 * translateError(error); // "Failed to connect to localhost: Connection refused"
 * ```
 */
export function translateError(error: unknown): string {
  const backendError = isBackendError(error) ? error : parseBackendError(error);
  return translateBackendError(backendError);
}

/**
 * Translate a BackendError to a localized message.
 */
function translateBackendError(error: BackendError): string {
  const { code, context, detail } = error;

  // Build the translation key for errors namespace
  const translationKey = `errors:${code}`;

  // Check if translation exists
  if (!i18n.exists(translationKey)) {
    // Log warning in development
    if (import.meta.env.DEV) {
      console.warn(`[i18n] Missing translation for error code: ${code}`);
    }

    // Fallback: use detail if available, otherwise the code itself
    return detail || code;
  }

  // Translate with context interpolation
  return String(
    i18n.t(translationKey, {
      ...context,
      defaultValue: detail || code,
    } as never)
  );
}

/**
 * Get a translation key for an error code.
 * Useful when you need the key but want to translate later.
 */
export function getErrorTranslationKey(code: string): string {
  return `errors:${code}`;
}

/**
 * Check if a translation exists for an error code.
 */
export function hasErrorTranslation(code: string): boolean {
  return i18n.exists(`errors:${code}`);
}

/**
 * Create a BackendError from code and optional context.
 * Useful for frontend-generated errors.
 */
export function createError(
  code: (typeof ErrorCode)[keyof typeof ErrorCode],
  context?: BackendError["context"],
  detail?: string
): BackendError {
  return {
    code,
    context,
    detail,
  };
}

/**
 * Translate and display an error as a toast notification.
 * This is a convenience function that combines translateError with sonner toast.
 */
export async function showErrorToast(error: unknown): Promise<void> {
  const { toast } = await import("sonner");
  const message = translateError(error);
  toast.error(message);
}
