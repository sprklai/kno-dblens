# Backend Error Codes

This document describes all error codes returned by the Kno backend. Error codes are used for internationalization - the frontend translates these codes to user-friendly messages in the user's language.

## Architecture

**Frontend-only i18n**: The Rust backend returns structured error objects with codes, and the React frontend translates them using `react-i18next`.

### Error Response Format

```json
{
  "code": "connection.failed",
  "context": {
    "host": "localhost",
    "detail": "Connection refused"
  },
  "detail": "Connection refused by host"
}
```

### Frontend Usage

```typescript
import { translateError } from "@/lib/translateError";

try {
  await invoke("connect_command", { config });
} catch (error) {
  const message = translateError(error);
  toast.error(message);
}
```

---

## Error Code Reference

### Connection Errors

| Code                      | Context Variables | Example Message                                      |
| ------------------------- | ----------------- | ---------------------------------------------------- |
| `connection.failed`       | `host`, `detail`  | "Failed to connect to localhost: Connection refused" |
| `connection.timeout`      | `seconds`         | "Connection timed out after 30 seconds"              |
| `connection.refused`      | `host`            | "Connection refused by localhost"                    |
| `connection.networkError` | `host`            | "Network error: Unable to reach localhost"           |
| `connection.sslError`     | `detail`          | "SSL/TLS error: Certificate expired"                 |
| `connection.closed`       | -                 | "Connection was closed unexpectedly"                 |

### Authentication Errors

| Code                      | Context Variables  | Example Message                                     |
| ------------------------- | ------------------ | --------------------------------------------------- |
| `auth.invalid`            | `user`             | "Invalid credentials for user 'admin'"              |
| `auth.expired`            | -                  | "Authentication has expired. Please reconnect."     |
| `auth.denied`             | `user`, `database` | "Access denied for user 'admin' to database 'mydb'" |
| `auth.missingCredentials` | -                  | "Username and password are required"                |

### Database Errors

| Code                       | Context Variables    | Example Message                                  |
| -------------------------- | -------------------- | ------------------------------------------------ |
| `database.notFound`        | `database`           | "Database 'mydb' not found"                      |
| `database.accessDenied`    | `database`           | "Access denied to database 'mydb'"               |
| `database.corrupted`       | -                    | "Database file appears to be corrupted"          |
| `database.locked`          | -                    | "Database is locked by another process"          |
| `database.versionMismatch` | `expected`, `actual` | "Database version mismatch: expected 12, got 11" |

### Workspace Errors

| Code                     | Context Variables | Example Message                                 |
| ------------------------ | ----------------- | ----------------------------------------------- |
| `workspace.notFound`     | -                 | "Workspace not found"                           |
| `workspace.createFailed` | `detail`          | "Failed to create workspace: Permission denied" |
| `workspace.deleteFailed` | `detail`          | "Failed to delete workspace: In use"            |
| `workspace.loadFailed`   | `detail`          | "Failed to load workspace: Corrupted data"      |

### Schema Errors

| Code                    | Context Variables | Example Message                             |
| ----------------------- | ----------------- | ------------------------------------------- |
| `schema.loadFailed`     | `detail`          | "Failed to load schema: Timeout"            |
| `schema.refreshFailed`  | `detail`          | "Failed to refresh schema: Connection lost" |
| `schema.tableNotFound`  | `table`           | "Table 'users' not found"                   |
| `schema.columnNotFound` | `column`, `table` | "Column 'email' not found in table 'users'" |
| `schema.parseError`     | `detail`          | "Failed to parse schema: Invalid DDL"       |

### Query Errors

| Code                    | Context Variables | Example Message                                  |
| ----------------------- | ----------------- | ------------------------------------------------ |
| `query.syntaxError`     | `detail`          | "SQL syntax error: Unexpected token"             |
| `query.executionFailed` | `detail`          | "Query execution failed: Division by zero"       |
| `query.timeout`         | `seconds`         | "Query timed out after 60 seconds"               |
| `query.cancelled`       | -                 | "Query was cancelled"                            |
| `query.tooManyResults`  | `limit`           | "Query returned too many results (limit: 10000)" |

### AI Errors

| Code                  | Context Variables | Example Message                                 |
| --------------------- | ----------------- | ----------------------------------------------- |
| `ai.unavailable`      | -                 | "AI service is currently unavailable"           |
| `ai.rateLimited`      | `seconds`         | "Too many requests. Please wait 30 seconds."    |
| `ai.invalidApiKey`    | -                 | "Invalid API key. Please check your settings."  |
| `ai.modelUnavailable` | `model`           | "Selected model 'gpt-4' is not available"       |
| `ai.responseFailed`   | `detail`          | "Failed to get AI response: Network error"      |
| `ai.contextTooLong`   | -                 | "Context is too long. Please reduce the input." |

### SSH Errors

| Code                            | Context Variables | Example Message                               |
| ------------------------------- | ----------------- | --------------------------------------------- |
| `ssh.connectionFailed`          | `detail`          | "SSH connection failed: Host unreachable"     |
| `ssh.authFailed`                | `user`            | "SSH authentication failed for user 'admin'"  |
| `ssh.keyInvalid`                | -                 | "Invalid SSH private key"                     |
| `ssh.keyPassphraseRequired`     | -                 | "SSH key passphrase required"                 |
| `ssh.hostKeyVerificationFailed` | -                 | "SSH host key verification failed"            |
| `ssh.tunnelFailed`              | `detail`          | "Failed to establish SSH tunnel: Port in use" |

### File Errors

| Code                 | Context Variables | Example Message                             |
| -------------------- | ----------------- | ------------------------------------------- |
| `file.notFound`      | `path`            | "File not found: /path/to/db.sqlite"        |
| `file.accessDenied`  | `path`            | "Access denied to file: /path/to/db.sqlite" |
| `file.readError`     | `path`            | "Error reading file: /path/to/db.sqlite"    |
| `file.writeError`    | `path`            | "Error writing file: /path/to/db.sqlite"    |
| `file.invalidFormat` | -                 | "Invalid file format"                       |

### Storage Errors

| Code                    | Context Variables | Example Message                       |
| ----------------------- | ----------------- | ------------------------------------- |
| `storage.quotaExceeded` | -                 | "Storage quota exceeded"              |
| `storage.saveFailed`    | `detail`          | "Failed to save data: Disk full"      |
| `storage.loadFailed`    | `detail`          | "Failed to load data: Corrupted"      |
| `storage.corruptedData` | -                 | "Stored data appears to be corrupted" |

### Validation Errors

| Code                       | Context Variables | Example Message                      |
| -------------------------- | ----------------- | ------------------------------------ |
| `validation.required`      | -                 | "This field is required"             |
| `validation.invalidEmail`  | -                 | "Please enter a valid email address" |
| `validation.invalidUrl`    | -                 | "Please enter a valid URL"           |
| `validation.invalidPort`   | -                 | "Port must be between 1 and 65535"   |
| `validation.invalidPath`   | -                 | "Please enter a valid file path"     |
| `validation.tooShort`      | `min`             | "Must be at least 3 characters"      |
| `validation.tooLong`       | `max`             | "Must be at most 255 characters"     |
| `validation.invalidFormat` | -                 | "Invalid format"                     |

### Generic Errors

| Code                      | Context Variables | Example Message                                |
| ------------------------- | ----------------- | ---------------------------------------------- |
| `generic.unknown`         | -                 | "An unknown error occurred"                    |
| `generic.unexpected`      | `detail`          | "An unexpected error occurred: Internal error" |
| `generic.notImplemented`  | -                 | "This feature is not yet implemented"          |
| `generic.operationFailed` | `detail`          | "Operation failed: See logs for details"       |

---

## Backend Implementation (Rust)

When returning errors from Tauri commands, use this pattern:

```rust
use serde_json::json;

// Bad - hardcoded message (not translatable)
.map_err(|e| format!("Failed to connect: {}", e))?

// Good - structured error with code
.map_err(|e| json!({
    "code": "connection.failed",
    "context": { "host": config.host },
    "detail": e.to_string()
}).to_string())?
```

### Helper Macro (Optional)

```rust
macro_rules! backend_error {
    ($code:expr) => {
        serde_json::json!({ "code": $code }).to_string()
    };
    ($code:expr, $($key:ident: $value:expr),*) => {
        serde_json::json!({
            "code": $code,
            "context": { $($key: $value),* }
        }).to_string()
    };
}

// Usage
return Err(backend_error!("connection.failed", host: config.host, detail: e.to_string()));
```

---

## Adding New Error Codes

1. Add the code to `src/types/errors.ts`:

   ```typescript
   export const ErrorCode = {
     // ...existing codes
     NEW_ERROR: "category.newError",
   };
   ```

2. Add translations to all locale files (`src/locales/*/errors.json`):

   ```json
   {
     "category": {
       "newError": "User-friendly message with {{context}}"
     }
   }
   ```

3. Update this documentation with the new code.

4. Use the new code in the backend:
   ```rust
   .map_err(|e| json!({ "code": "category.newError", "context": {...} }).to_string())?
   ```
