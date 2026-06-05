# Internationalization (i18n) - Implementation Tasks

> [!NOTE]
> **Architecture Decision**: Frontend-only i18n. The Rust backend returns error codes/keys; React handles all translations. This centralizes translation logic and keeps the backend language-agnostic.

## Overview

Internationalization adds multi-language support to Kno, enabling users worldwide to understand databases in their preferred language.

### Why Frontend-Only i18n

| Approach             | Pros                                                           | Cons                                                 |
| -------------------- | -------------------------------------------------------------- | ---------------------------------------------------- |
| **Frontend-only** ✅ | Single source of truth, simpler backend, richer error handling | Slightly larger frontend bundle                      |
| Backend + Frontend   | Error messages in logs are localized                           | Two translation systems, complex, harder to maintain |

### Key Decisions

1. **Library**: `react-i18next` - mature, TypeScript support, lazy loading, Suspense integration
2. **Format**: JSON with ICU MessageFormat for plurals, numbers, dates
3. **Namespaces**: Feature-based (common, connection, workspace, onboarding, settings, errors)
4. **Backend Pattern**: Return `{ code: "ERROR_CODE", context: {...} }` instead of translated strings

### Dependencies

- Requires Phase 3 (Frontend UI) ✅
- Requires Phase 4 (IPC Commands) ✅
- No backend Rust changes required (only error code pattern)

---

## Progress Tracking

| Phase | Description                        | Status     | Progress |
| ----- | ---------------------------------- | ---------- | -------- |
| 8.1   | Infrastructure Setup               | ⏳ Pending | 0%       |
| 8.2   | Translation File Structure         | ⏳ Pending | 0%       |
| 8.3   | Backend Error Code Pattern         | ⏳ Pending | 0%       |
| 8.4   | High-Priority Component Extraction | ⏳ Pending | 0%       |
| 8.5   | Route File Extraction              | ⏳ Pending | 0%       |
| 8.6   | Remaining Component Extraction     | ⏳ Pending | 0%       |
| 8.7   | Form Validation Messages           | ⏳ Pending | 0%       |
| 8.8   | Language Selector & Persistence    | ⏳ Pending | 0%       |
| 8.9   | CI/CD & Tooling                    | ⏳ Pending | 0%       |
| 8.10  | Second Language & Testing          | ⏳ Pending | 0%       |

**Overall Progress: 0%**

---

## Phase 8.1: Infrastructure Setup

Install i18n libraries and create base configuration.

### Task 8.1.1: Install Dependencies

**Estimated Time**: 15 minutes

```bash
pnpm add react-i18next i18next i18next-browser-languagedetector
pnpm add -D i18next-parser @types/i18next
```

**Dependencies**:

| Package                            | Purpose                            |
| ---------------------------------- | ---------------------------------- |
| `react-i18next`                    | React bindings for i18next         |
| `i18next`                          | Core i18n framework                |
| `i18next-browser-languagedetector` | Auto-detect user language          |
| `i18next-parser`                   | Extract translation keys from code |

### Task 8.1.2: Create i18n Configuration

**File**: `src/lib/i18n.ts`

**Requirements**:

- Initialize i18next with React bindings
- Configure language detection (localStorage → navigator → default)
- Set fallback language to English
- Enable namespace lazy loading
- Configure interpolation (no HTML escaping for React)

### Task 8.1.3: Integrate with App Entry

**File**: `src/main.tsx`

**Requirements**:

- Import i18n configuration before React renders
- Wrap app with Suspense for async translation loading
- Add loading fallback for initial translation fetch

### Task 8.1.4: Create Type-Safe Translation Hook

**File**: `src/hooks/useTypedTranslation.ts`

**Requirements**:

- Wrapper around `useTranslation` with typed namespace support
- Auto-complete for translation keys
- Type checking for interpolation variables

---

## Phase 8.2: Translation File Structure

Create organized translation files with namespace separation.

### Task 8.2.1: Create Directory Structure

```
src/locales/
├── en/
│   ├── common.json        # Shared: buttons, labels, statuses
│   ├── connection.json    # Connection dialog strings
│   ├── workspace.json     # Workspace views
│   ├── onboarding.json    # Onboarding flow
│   ├── settings.json      # Settings page
│   ├── schema.json        # Schema explorer
│   ├── query.json         # Query understanding
│   ├── chat.json          # Chat interface
│   └── errors.json        # Error messages (from backend codes)
├── es/                    # Spanish translations
│   └── ... (same structure)
├── index.ts               # Namespace exports
└── types.ts               # TypeScript definitions
```

### Task 8.2.2: Create Common Namespace

**File**: `src/locales/en/common.json`

**Contents**:

| Key Category  | Examples                                                      |
| ------------- | ------------------------------------------------------------- |
| Buttons       | `save`, `cancel`, `delete`, `edit`, `back`, `next`, `confirm` |
| Labels        | `name`, `description`, `status`, `type`, `created`, `updated` |
| States        | `loading`, `error`, `success`, `empty`, `pending`             |
| Actions       | `connect`, `disconnect`, `refresh`, `export`, `import`        |
| Confirmations | `areYouSure`, `confirmDelete`, `unsavedChanges`               |

### Task 8.2.3: Create Connection Namespace

**File**: `src/locales/en/connection.json`

**Contents**:

| Key Category   | Examples                                                       |
| -------------- | -------------------------------------------------------------- |
| Dialog         | `title`, `subtitle`, `newConnection`                           |
| Database Types | `sqlite`, `postgresql`, `mysql`, `mongodb`                     |
| Form Fields    | `host`, `port`, `database`, `username`, `password`, `dbPath`   |
| Validation     | `hostRequired`, `portInvalid`, `pathRequired`                  |
| Status         | `testing`, `connected`, `failed`, `connecting`                 |
| SSH            | `sshEnabled`, `sshHost`, `sshPort`, `privateKey`, `passphrase` |
| Helpers        | `defaultPort`, `localPath`, `srvFormat`                        |

### Task 8.2.4: Create Workspace Namespace

**File**: `src/locales/en/workspace.json`

**Contents**:

| Key Category  | Examples                                                |
| ------------- | ------------------------------------------------------- |
| Sidebar       | `tables`, `views`, `search`, `noResults`                |
| Actions       | `switchWorkspace`, `deleteWorkspace`, `renameWorkspace` |
| Status        | `connected`, `disconnected`, `lastAccessed`             |
| Table Details | `columns`, `relationships`, `statistics`, `indexes`     |

### Task 8.2.5: Create Error Namespace

**File**: `src/locales/en/errors.json`

**Requirements**:

- Map backend error codes to user-friendly messages
- Include context placeholders (`{{host}}`, `{{error}}`)
- Group by error category (connection, validation, permission, database)

**Key Mapping**:

| Backend Code          | Translation Key             | Example Message                             |
| --------------------- | --------------------------- | ------------------------------------------- |
| `CONNECTION_FAILED`   | `errors.connection.failed`  | "Failed to connect to {{host}}: {{detail}}" |
| `AUTH_INVALID`        | `errors.auth.invalid`       | "Invalid credentials for {{user}}"          |
| `WORKSPACE_NOT_FOUND` | `errors.workspace.notFound` | "Workspace not found"                       |
| `SCHEMA_LOAD_FAILED`  | `errors.schema.loadFailed`  | "Failed to load schema: {{detail}}"         |

### Task 8.2.6: Create Remaining Namespaces

Create translation files for:

- `onboarding.json` - Onboarding wizard strings
- `settings.json` - Settings page strings
- `schema.json` - Schema explorer strings
- `query.json` - Query understanding strings
- `chat.json` - Chat interface strings

---

## Phase 8.3: Backend Error Code Pattern

Refactor Rust error messages to return structured error codes.

### Task 8.3.1: Define Error Code Types

**File**: `src/types/errors.ts` (frontend)

**Requirements**:

- TypeScript enum/const for all error codes
- Type for error response structure
- Error context types per error category

```typescript
interface BackendError {
  code: ErrorCode;
  context?: Record<string, string | number>;
  detail?: string;
}
```

### Task 8.3.2: Create Error Translation Helper

**File**: `src/lib/translateError.ts`

**Requirements**:

- Function to convert `BackendError` to translated string
- Fallback to code if translation missing
- Log warning for missing translations

### Task 8.3.3: Document Backend Error Codes

**File**: `docs/i18n/ERROR_CODES.md`

**Requirements**:

- List all error codes returned by backend
- Document context variables for each
- Example translations in English

### Task 8.3.4: Update Workspace Commands (Backend)

**Files**: `src-tauri/src/commands/*.rs`

**Pattern Change**:

```rust
// Before
.map_err(|e| format!("Failed to connect: {}", e))?

// After
.map_err(|e| json!({
    "code": "CONNECTION_FAILED",
    "context": { "host": host },
    "detail": e.to_string()
}).to_string())?
```

**Scope**: Update error returns in all 18 command files.

---

## Phase 8.4: High-Priority Component Extraction

Extract strings from components with highest string density.

### Task 8.4.1: ConnectionDialogSimple.tsx

**File**: `src/components/ConnectionDialogSimple.tsx` (~1000 lines)

**String Categories**:

- Dialog title and description
- Database type labels and descriptions
- Form field labels and placeholders
- Validation error messages
- Connection status messages
- SSH configuration labels
- Helper text and tooltips

**Approach**:

1. Replace hardcoded strings with `t('connection.key')`
2. Move Zod validation messages to translation keys
3. Use `Trans` component for strings with JSX

### Task 8.4.2: OnboardingWizard Components

**Directory**: `src/components/onboarding/`

**Files**:

- `OnboardingWizard.tsx`
- `StepIndicator.tsx`
- Related step components

**String Categories**:

- Step titles and descriptions
- Progress indicators
- Navigation buttons
- Welcome messages
- Completion messages

### Task 8.4.3: Settings Components

**Directory**: `src/components/settings/`

**Files**:

- Settings dialog components
- LLM configuration
- Privacy settings
- Cache management

**String Categories**:

- Section headers
- Setting labels and descriptions
- Toggle labels
- Button text

---

## Phase 8.5: Route File Extraction

Extract strings from route components.

### Task 8.5.1: index.tsx (Home Route)

**File**: `src/routes/index.tsx`

**Strings**: Welcome message, connection prompts, empty state text

### Task 8.5.2: workspace.$id.tsx

**File**: `src/routes/workspace.$id.tsx`

**Strings**: Loading states, connection status, workspace header

### Task 8.5.3: workspace.$id.table.$table.tsx

**File**: `src/routes/workspace.$id.table.$table.tsx`

**Strings**: Table detail labels, column headers, relationship labels

### Task 8.5.4: workspace.$id.query.tsx

**File**: `src/routes/workspace.$id.query.tsx`

**Strings**: Query input labels, explanation sections, comparison labels

### Task 8.5.5: workspace.$id.onboarding.tsx

**File**: `src/routes/workspace.$id.onboarding.tsx`

**Strings**: Onboarding dashboard text, entity labels, pattern descriptions

### Task 8.5.6: settings.tsx

**File**: `src/routes/settings.tsx`

**Strings**: Settings page title, section headers, form labels

---

## Phase 8.6: Remaining Component Extraction

Extract strings from all remaining components.

### Task 8.6.1: Schema Explorer Components

**Directory**: `src/components/` (schema-related)

**Components**:

- `SchemaTree.tsx`
- `TableDetailPanel.tsx`
- `ColumnList.tsx`
- `RelationshipList.tsx`
- `RelationshipGraph.tsx`

### Task 8.6.2: Explanation Components

**Components**:

- `ExplanationPanel.tsx`
- `EvidenceCitation.tsx`
- `ConfidenceIndicator.tsx`
- `AnnotationInput.tsx`

### Task 8.6.3: Chat Components

**Components**:

- `DatabaseChatMessage.tsx`
- Chat input components
- Message history components

### Task 8.6.4: ERD Components

**Directory**: `src/components/erd/`

**Strings**: Node labels, edge labels, legend text

### Task 8.6.5: UI Components with Text

**Directory**: `src/components/ui/`

**Components with text**: Any UI components with default text (empty states, loading text)

---

## Phase 8.7: Form Validation Messages

Internationalize all form validation using Zod.

### Task 8.7.1: Create Zod i18n Integration

**File**: `src/lib/zodI18n.ts`

**Requirements**:

- Custom error map that uses i18next
- Support for field-specific messages
- Support for validation-specific messages (min, max, required, email, etc.)

### Task 8.7.2: Update Connection Form Validation

**File**: `src/components/ConnectionDialogSimple.tsx`

**Zod Schema Changes**:

```typescript
// Before
z.string().min(1, "Host is required");

// After
z.string().min(1, { message: "validation.hostRequired" });
```

### Task 8.7.3: Update All Form Schemas

Update Zod schemas in all form components to use translation keys.

---

## Phase 8.8: Language Selector & Persistence

Add UI for language selection and persist preference.

### Task 8.8.1: Create Language Selector Component

**File**: `src/components/settings/LanguageSelector.tsx`

**Requirements**:

- Dropdown with available languages
- Flag icons (optional)
- Native language names ("English", "Español", "日本語")
- Instant language switch without reload

### Task 8.8.2: Add to Settings Page

**File**: `src/routes/settings.tsx`

**Requirements**:

- Add Language section to settings
- Position prominently (top of General section)

### Task 8.8.3: Persist Language Preference

**Options**:

1. `localStorage` (simple, works offline)
2. Tauri store (consistent with other settings)

**Requirements**:

- Load saved preference on app start
- Update preference when changed
- Sync with OS language detection as fallback

### Task 8.8.4: Auto-Detect Language

**Requirements**:

- Use `i18next-browser-languagedetector`
- Detection order: saved preference → Tauri OS setting → navigator.language → fallback
- Handle language variants (es-MX → es → en)

---

## Phase 8.9: CI/CD & Tooling

Add tooling to prevent translation regressions.

### Task 8.9.1: Configure i18next-parser

**File**: `i18next-parser.config.js`

**Requirements**:

- Scan `src/` for translation keys
- Output to `src/locales/`
- Configure namespaces
- Set up key sorting

### Task 8.9.2: Add Extraction Script

**File**: `package.json`

```json
{
  "scripts": {
    "i18n:extract": "i18next-parser",
    "i18n:check": "i18next-parser --fail-on-update"
  }
}
```

### Task 8.9.3: Add ESLint Plugin

**Package**: `eslint-plugin-i18next`

**Requirements**:

- Warn on untranslated string literals in JSX
- Ignore specific patterns (CSS classes, data attributes)

### Task 8.9.4: Add CI Check

**File**: `.github/workflows/i18n.yml` (or add to existing)

**Requirements**:

- Run `pnpm run i18n:check` on PRs
- Fail if new keys added without translations
- Report missing translations for non-default languages

### Task 8.9.5: Create Translation Contribution Guide

**File**: `docs/i18n/CONTRIBUTING.md`

**Contents**:

- How to add new translations
- Key naming conventions
- Pluralization rules
- Testing translations
- How to add a new language

---

## Phase 8.10: Second Language & Testing

Add a second language and test the complete flow.

### Task 8.10.1: Choose Initial Languages

**Recommended based on developer community**:

1. English (en) - Default ✅
2. Spanish (es) - Large developer community
3. Japanese (ja) - Tauri has strong Japan presence (optional)

### Task 8.10.2: Create Spanish Translations

**Directory**: `src/locales/es/`

**Requirements**:

- Translate all 9 namespace files
- Review for natural phrasing (not literal translation)
- Handle pluralization correctly

### Task 8.10.3: Test Language Switching

**Test Cases**:

- [ ] Switch language in settings
- [ ] Preference persists across restart
- [ ] All UI text updates immediately
- [ ] Error messages display in selected language
- [ ] Dates/numbers format correctly
- [ ] Plurals work correctly ("1 table" vs "5 tables")
- [ ] No untranslated strings visible

### Task 8.10.4: Test RTL (if applicable)

If adding RTL language (Arabic, Hebrew):

- [ ] Layout mirrors correctly
- [ ] Text alignment correct
- [ ] Icons flip appropriately

### Task 8.10.5: Test Edge Cases

- [ ] Long translations don't break layout
- [ ] Missing translations fall back to English
- [ ] Language auto-detection works
- [ ] Works offline (bundled translations)

---

## How to Translate for Different Languages

This section describes the complete workflow for adding new language translations to Kno.

### Step 1: Prepare the Language Directory

Create a new directory for your language using the ISO 639-1 language code:

```bash
# Example for French
mkdir -p src/locales/fr

# Example for German
mkdir -p src/locales/de

# Example for Japanese
mkdir -p src/locales/ja
```

**Common language codes**:

| Language   | Code | Native Name |
| ---------- | ---- | ----------- |
| English    | en   | English     |
| Spanish    | es   | Español     |
| French     | fr   | Français    |
| German     | de   | Deutsch     |
| Japanese   | ja   | 日本語      |
| Chinese    | zh   | 中文        |
| Portuguese | pt   | Português   |
| Korean     | ko   | 한국어      |
| Arabic     | ar   | العربية     |
| Hindi      | hi   | हिन्दी      |

### Step 2: Copy English Files as Template

```bash
# Copy all English files to your new language directory
cp src/locales/en/*.json src/locales/fr/
```

### Step 3: Translate Each File

Each namespace file contains a flat or nested JSON structure. Translate the **values**, not the keys:

**Original (`en/common.json`)**:

```json
{
  "buttons": {
    "save": "Save",
    "cancel": "Cancel",
    "delete": "Delete"
  },
  "states": {
    "loading": "Loading...",
    "error": "An error occurred"
  }
}
```

**Translated (`fr/common.json`)**:

```json
{
  "buttons": {
    "save": "Enregistrer",
    "cancel": "Annuler",
    "delete": "Supprimer"
  },
  "states": {
    "loading": "Chargement...",
    "error": "Une erreur s'est produite"
  }
}
```

### Step 4: Handle Pluralization

ICU MessageFormat supports complex pluralization. Different languages have different plural rules:

**English (2 forms: one, other)**:

```json
{
  "tableCount": "{count, plural, one {# table} other {# tables}}"
}
```

**French (2 forms: one, other, but "one" includes 0)**:

```json
{
  "tableCount": "{count, plural, one {# table} other {# tables}}"
}
```

**Russian (3 forms: one, few, many, other)**:

```json
{
  "tableCount": "{count, plural, one {# таблица} few {# таблицы} many {# таблиц} other {# таблицы}}"
}
```

**Arabic (6 forms: zero, one, two, few, many, other)**:

```json
{
  "tableCount": "{count, plural, zero {لا جداول} one {جدول واحد} two {جدولان} few {# جداول} many {# جدولاً} other {# جدول}}"
}
```

**Plural Categories by Language**:

| Language | Categories                       |
| -------- | -------------------------------- |
| English  | one, other                       |
| French   | one, other                       |
| Spanish  | one, other                       |
| German   | one, other                       |
| Russian  | one, few, many, other            |
| Polish   | one, few, many, other            |
| Arabic   | zero, one, two, few, many, other |
| Japanese | other (no plural forms)          |
| Chinese  | other (no plural forms)          |

### Step 5: Handle Interpolation

Keep placeholders exactly as they are - only translate the surrounding text:

**Original**:

```json
{
  "connectionSuccess": "Connected to {{host}}. Found {{count}} tables."
}
```

**French**:

```json
{
  "connectionSuccess": "Connecté à {{host}}. {{count}} tables trouvées."
}
```

**Note**: Placeholders use `{{variable}}` syntax and must remain unchanged.

### Step 6: Handle Date/Time/Number Formatting

Use ICU format for locale-aware formatting:

```json
{
  "lastAccessed": "Last accessed {date, date, medium}",
  "fileSize": "Size: {size, number, compact}"
}
```

These automatically format according to the user's locale settings.

### Step 7: Register the New Language

Add your language to the i18n configuration:

**File**: `src/lib/i18n.ts`

```typescript
const resources = {
  en: {
    /* ... */
  },
  es: {
    /* ... */
  },
  fr: {
    // Add new language
    common: require("../locales/fr/common.json"),
    connection: require("../locales/fr/connection.json"),
    // ... other namespaces
  },
};

export const supportedLanguages = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "es", name: "Spanish", nativeName: "Español" },
  { code: "fr", name: "French", nativeName: "Français" }, // Add entry
];
```

### Step 8: Test Your Translations

1. **Run the app**: `pnpm run tauri dev`
2. **Switch language**: Go to Settings → Language → Select your language
3. **Verify all screens**: Navigate through all routes and features
4. **Check edge cases**:
   - Long text doesn't overflow
   - Plurals work (try count=0, 1, 2, 5, 21)
   - Error messages display correctly

### Step 9: Handle RTL Languages (Arabic, Hebrew)

For right-to-left languages, additional CSS is needed:

**File**: `src/styles/rtl.css`

```css
[dir="rtl"] {
  direction: rtl;
  text-align: right;
}

[dir="rtl"] .icon-before {
  margin-right: 0;
  margin-left: 0.5rem;
}
```

**i18n Configuration**:

```typescript
const rtlLanguages = ["ar", "he", "fa", "ur"];

i18n.on("languageChanged", (lng) => {
  document.documentElement.dir = rtlLanguages.includes(lng) ? "rtl" : "ltr";
});
```

### Translation Quality Guidelines

| Guideline            | Description                                                                   |
| -------------------- | ----------------------------------------------------------------------------- |
| **Natural phrasing** | Translate meaning, not words. Avoid literal translations.                     |
| **Consistency**      | Use the same term for the same concept throughout.                            |
| **Context**          | Consider where the string appears (button vs. heading vs. description).       |
| **Length**           | Some languages expand (German +30%) or contract (Chinese -20%). Test layouts. |
| **Technical terms**  | Database terms may stay in English or use established translations.           |
| **Brand names**      | Keep product names unchanged (e.g., "Kno", "SQLite").                         |

### Translation Workflow Options

**Option 1: Manual Translation**

1. Developers extract new keys
2. Translator receives JSON files
3. Translator returns translated files
4. Developer integrates and tests

**Option 2: Translation Management Platform**

Platforms like Crowdin, Lokalise, or Phrase provide:

- Web-based translation editor
- Automatic key syncing with codebase
- Translation memory and glossaries
- Collaboration features for multiple translators
- Quality checks and review workflows

**Recommended Platforms**:

| Platform | Best For             | Pricing      |
| -------- | -------------------- | ------------ |
| Crowdin  | Open source projects | Free for OSS |
| Lokalise | Professional teams   | Paid         |
| Phrase   | Enterprise           | Paid         |
| Weblate  | Self-hosted          | Free         |

---

## File Summary

### New Files to Create

| File                                           | Purpose                        |
| ---------------------------------------------- | ------------------------------ |
| `src/lib/i18n.ts`                              | i18n configuration             |
| `src/lib/translateError.ts`                    | Backend error translation      |
| `src/lib/zodI18n.ts`                           | Zod validation i18n            |
| `src/hooks/useTypedTranslation.ts`             | Type-safe translation hook     |
| `src/locales/en/*.json`                        | English translations (9 files) |
| `src/locales/es/*.json`                        | Spanish translations (9 files) |
| `src/locales/index.ts`                         | Namespace exports              |
| `src/locales/types.ts`                         | TypeScript definitions         |
| `src/components/settings/LanguageSelector.tsx` | Language picker UI             |
| `i18next-parser.config.js`                     | Key extraction config          |
| `docs/i18n/ERROR_CODES.md`                     | Error code documentation       |
| `docs/i18n/CONTRIBUTING.md`                    | Translation guide              |

### Files to Modify

| File                                        | Changes                                |
| ------------------------------------------- | -------------------------------------- |
| `src/main.tsx`                              | Add i18n initialization                |
| `src/components/ConnectionDialogSimple.tsx` | Extract ~200 strings                   |
| `src/components/onboarding/*.tsx`           | Extract strings                        |
| `src/components/settings/*.tsx`             | Extract strings, add language selector |
| `src/routes/*.tsx`                          | Extract strings (7 files)              |
| `src-tauri/src/commands/*.rs`               | Return error codes (18 files)          |
| `package.json`                              | Add i18n scripts                       |
| `biome.json`                                | Add i18n lint rules                    |

---

## Estimated Effort

| Phase                        | Tasks  | Estimated Hours |
| ---------------------------- | ------ | --------------- |
| 8.1 Infrastructure           | 4      | 2-3             |
| 8.2 Translation Files        | 6      | 3-4             |
| 8.3 Backend Error Codes      | 4      | 4-6             |
| 8.4 High-Priority Components | 3      | 6-8             |
| 8.5 Route Extraction         | 6      | 4-5             |
| 8.6 Remaining Components     | 5      | 4-6             |
| 8.7 Form Validation          | 3      | 2-3             |
| 8.8 Language Selector        | 4      | 3-4             |
| 8.9 CI/CD & Tooling          | 5      | 3-4             |
| 8.10 Second Language         | 5      | 4-6             |
| **Total**                    | **45** | **35-49 hours** |

---

## Best Practices Reference

### Key Naming Convention

```
{namespace}.{feature}.{element}

Examples:
- connection.form.hostLabel
- connection.validation.hostRequired
- workspace.sidebar.searchPlaceholder
- errors.connection.failed
```

### Pluralization (ICU Format)

```json
{
  "tableCount": "{count, plural, one {# table} other {# tables}}",
  "columnCount": "{count, plural, =0 {No columns} one {# column} other {# columns}}"
}
```

### Interpolation

```json
{
  "connectionSuccess": "Connected to {{host}}. Found {{count}} tables.",
  "lastAccessed": "Last accessed {{date, datetime}}"
}
```

### Component Pattern

```typescript
import { useTranslation } from 'react-i18next';

function MyComponent() {
  const { t } = useTranslation('connection');

  return (
    <Button>{t('form.submit')}</Button>
  );
}
```

---

## Migration Checklist

- [ ] Dependencies installed
- [ ] i18n configuration created
- [ ] Directory structure created
- [ ] English translations extracted (all 9 namespaces)
- [ ] Type-safe key system in place
- [ ] Backend error codes implemented
- [ ] All components migrated
- [ ] Form validation internationalized
- [ ] Language selector added
- [ ] Language persisted across sessions
- [ ] CI checks added
- [ ] Second language added
- [ ] All tests passing
- [ ] Documentation complete
