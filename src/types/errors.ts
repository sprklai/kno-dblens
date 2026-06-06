/**
 * Error codes returned by the backend.
 * These codes are mapped to translation keys in src/locales/{lang}/errors.json
 */
export const ErrorCode = {
  // Connection errors
  CONNECTION_FAILED: "connection.failed",
  CONNECTION_TIMEOUT: "connection.timeout",
  CONNECTION_REFUSED: "connection.refused",
  CONNECTION_NETWORK_ERROR: "connection.networkError",
  CONNECTION_SSL_ERROR: "connection.sslError",
  CONNECTION_CLOSED: "connection.closed",

  // Authentication errors
  AUTH_INVALID: "auth.invalid",
  AUTH_EXPIRED: "auth.expired",
  AUTH_DENIED: "auth.denied",
  AUTH_MISSING_CREDENTIALS: "auth.missingCredentials",

  // Database errors
  DATABASE_NOT_FOUND: "database.notFound",
  DATABASE_ACCESS_DENIED: "database.accessDenied",
  DATABASE_CORRUPTED: "database.corrupted",
  DATABASE_LOCKED: "database.locked",
  DATABASE_VERSION_MISMATCH: "database.versionMismatch",

  // Workspace errors
  WORKSPACE_NOT_FOUND: "workspace.notFound",
  WORKSPACE_CREATE_FAILED: "workspace.createFailed",
  WORKSPACE_DELETE_FAILED: "workspace.deleteFailed",
  WORKSPACE_LOAD_FAILED: "workspace.loadFailed",

  // Schema errors
  SCHEMA_LOAD_FAILED: "schema.loadFailed",
  SCHEMA_REFRESH_FAILED: "schema.refreshFailed",
  SCHEMA_TABLE_NOT_FOUND: "schema.tableNotFound",
  SCHEMA_COLUMN_NOT_FOUND: "schema.columnNotFound",
  SCHEMA_PARSE_ERROR: "schema.parseError",

  // Query errors
  QUERY_SYNTAX_ERROR: "query.syntaxError",
  QUERY_EXECUTION_FAILED: "query.executionFailed",
  QUERY_TIMEOUT: "query.timeout",
  QUERY_CANCELLED: "query.cancelled",
  QUERY_TOO_MANY_RESULTS: "query.tooManyResults",

  // AI errors
  AI_UNAVAILABLE: "ai.unavailable",
  AI_RATE_LIMITED: "ai.rateLimited",
  AI_INVALID_API_KEY: "ai.invalidApiKey",
  AI_MODEL_UNAVAILABLE: "ai.modelUnavailable",
  AI_RESPONSE_FAILED: "ai.responseFailed",
  AI_CONTEXT_TOO_LONG: "ai.contextTooLong",

  // SSH errors
  SSH_CONNECTION_FAILED: "ssh.connectionFailed",
  SSH_AUTH_FAILED: "ssh.authFailed",
  SSH_KEY_INVALID: "ssh.keyInvalid",
  SSH_KEY_PASSPHRASE_REQUIRED: "ssh.keyPassphraseRequired",
  SSH_HOST_KEY_VERIFICATION_FAILED: "ssh.hostKeyVerificationFailed",
  SSH_TUNNEL_FAILED: "ssh.tunnelFailed",

  // File errors
  FILE_NOT_FOUND: "file.notFound",
  FILE_ACCESS_DENIED: "file.accessDenied",
  FILE_READ_ERROR: "file.readError",
  FILE_WRITE_ERROR: "file.writeError",
  FILE_INVALID_FORMAT: "file.invalidFormat",

  // Storage errors
  STORAGE_QUOTA_EXCEEDED: "storage.quotaExceeded",
  STORAGE_SAVE_FAILED: "storage.saveFailed",
  STORAGE_LOAD_FAILED: "storage.loadFailed",
  STORAGE_CORRUPTED_DATA: "storage.corruptedData",

  // Validation errors
  VALIDATION_REQUIRED: "validation.required",
  VALIDATION_INVALID_EMAIL: "validation.invalidEmail",
  VALIDATION_INVALID_URL: "validation.invalidUrl",
  VALIDATION_INVALID_PORT: "validation.invalidPort",
  VALIDATION_INVALID_PATH: "validation.invalidPath",
  VALIDATION_TOO_SHORT: "validation.tooShort",
  VALIDATION_TOO_LONG: "validation.tooLong",
  VALIDATION_INVALID_FORMAT: "validation.invalidFormat",

  // Generic errors
  UNKNOWN: "generic.unknown",
  UNEXPECTED: "generic.unexpected",
  NOT_IMPLEMENTED: "generic.notImplemented",
  OPERATION_FAILED: "generic.operationFailed",
} as const;

export type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Context data that can be interpolated into error messages.
 * Each error code can have specific context fields.
 */
export interface ErrorContext {
  // Connection context
  host?: string;
  port?: number;
  detail?: string;
  seconds?: number;

  // Auth context
  user?: string;
  database?: string;

  // Schema context
  table?: string;
  column?: string;
  expected?: string;
  actual?: string;

  // Query context
  limit?: number;

  // AI context
  model?: string;

  // File context
  path?: string;

  // Validation context
  min?: number;
  max?: number;

  // Generic
  error?: string;
}

/**
 * Structured error response from the backend.
 * This is the format we expect from Rust commands when they fail.
 */
export interface BackendError {
  /** The error code, maps to translation key */
  code: ErrorCodeType | string;
  /** Optional context for interpolation */
  context?: ErrorContext;
  /** Optional raw error detail for debugging */
  detail?: string;
}

/**
 * Type guard to check if an error is a BackendError
 */
export function isBackendError(error: unknown): error is BackendError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as BackendError).code === "string"
  );
}

/**
 * Parse a backend error from a string (JSON) or return a generic error.
 * Backend may return JSON-stringified BackendError or plain error message.
 */
export function parseBackendError(error: unknown): BackendError {
  // Already a BackendError
  if (isBackendError(error)) {
    return error;
  }

  // String that might be JSON
  if (typeof error === "string") {
    try {
      const parsed = JSON.parse(error);
      if (isBackendError(parsed)) {
        return parsed;
      }
    } catch {
      // Not JSON, treat as plain error message
      return {
        code: ErrorCode.UNEXPECTED,
        context: { detail: error },
        detail: error,
      };
    }
  }

  // Error object
  if (error instanceof Error) {
    return {
      code: ErrorCode.UNEXPECTED,
      context: { detail: error.message },
      detail: error.message,
    };
  }

  // Unknown error type
  return {
    code: ErrorCode.UNKNOWN,
    detail: String(error),
  };
}
