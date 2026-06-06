import { z } from "zod";

import i18n from "./i18n";

/**
 * Get a translated validation error message.
 * @param key - Translation key in errors namespace
 * @param options - Interpolation options
 */
function t(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(`errors:${key}`, options as never));
}

/**
 * Helper to create a required string with translated error.
 */
export function requiredString() {
  return z.string().min(1, { error: t("validation.required") });
}

/**
 * Helper for port validation (1-65535).
 */
export function portNumber() {
  return z
    .number()
    .int()
    .min(1, { error: t("validation.invalidPort") })
    .max(65535, { error: t("validation.invalidPort") });
}

/**
 * Helper for optional port that accepts string input (from form).
 */
export function optionalPortString() {
  return z
    .string()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        const num = Number.parseInt(val, 10);
        return !Number.isNaN(num) && num >= 1 && num <= 65535;
      },
      { error: t("validation.invalidPort") }
    );
}

/**
 * Helper for required email validation.
 */
export function emailString() {
  return z.string().email({ error: t("validation.invalidEmail") });
}

/**
 * Helper for URL validation.
 */
export function urlString() {
  return z.string().url({ error: t("validation.invalidUrl") });
}

/**
 * Helper for file path validation.
 */
export function pathString() {
  return z
    .string()
    .min(1, { error: t("validation.required") })
    .refine(
      (val) => {
        // Basic path validation - starts with / or drive letter
        return /^(\/|[a-zA-Z]:)/.test(val);
      },
      { error: t("validation.invalidPath") }
    );
}

/**
 * Create a custom validation refinement with an i18n translation key.
 *
 * @example
 * ```tsx
 * const portSchema = z.number()
 *   .refine(
 *     (val) => val >= 1 && val <= 65535,
 *     i18nRefinement("validation.invalidPort")
 *   );
 * ```
 */
export function i18nRefinement(
  key: string,
  params?: Record<string, unknown>
): { error: string } {
  return {
    error: t(key, params),
  };
}
