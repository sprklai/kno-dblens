# Contributing Translations

Thank you for your interest in translating Kno! This guide explains how to add new translations or improve existing ones.

## Quick Start

### For Existing Languages

1. Edit the JSON files in `src/locales/{language}/`
2. Test your changes: `pnpm run tauri dev`
3. Submit a pull request

### For New Languages

1. Create a new directory: `mkdir src/locales/{code}` (use ISO 639-1 code)
2. Copy English files: `cp src/locales/en/*.json src/locales/{code}/`
3. Translate all values (not keys!)
4. Register in `src/lib/i18n.ts`
5. Test and submit PR

---

## Directory Structure

```
src/locales/
├── en/                    # English (default)
│   ├── common.json        # Shared strings (buttons, labels)
│   ├── connection.json    # Database connection dialog
│   ├── workspace.json     # Workspace views
│   ├── onboarding.json    # Onboarding wizard
│   ├── settings.json      # Settings page
│   ├── schema.json        # Schema explorer
│   ├── query.json         # Query understanding
│   ├── chat.json          # AI chat interface
│   └── errors.json        # Error messages
├── es/                    # Spanish
│   └── ... (same files)
├── index.ts               # Exports
└── types.ts               # TypeScript definitions
```

---

## Translation Guidelines

### 1. Key Naming Convention

Keys use dot notation: `{namespace}.{category}.{element}`

```
connection.form.hostLabel       # Form field label
connection.validation.hostRequired  # Validation message
workspace.sidebar.searchPlaceholder  # UI placeholder
errors.connection.failed        # Error message
```

### 2. What to Translate

**Translate:**

- Button text, labels, descriptions
- Error messages and help text
- Placeholders and tooltips
- Status messages

**Don't Translate:**

- Technical terms if no established translation exists
- Brand names ("Kno", "SQLite", "PostgreSQL")
- Variable placeholders (`{{host}}`, `{{count}}`)
- Code or SQL keywords

### 3. Variable Interpolation

Keep `{{variable}}` placeholders exactly as-is:

```json
// English
"connectionSuccess": "Connected to {{host}}. Found {{count}} tables."

// Spanish
"connectionSuccess": "Conectado a {{host}}. Se encontraron {{count}} tablas."
```

### 4. Pluralization

Use ICU MessageFormat for plurals:

```json
// English (2 forms: one, other)
"tableCount": "{count, plural, one {# table} other {# tables}}"

// Russian (4 forms: one, few, many, other)
"tableCount": "{count, plural, one {# таблица} few {# таблицы} many {# таблиц} other {# таблицы}}"
```

**Plural categories by language:**

| Language | Categories                       |
| -------- | -------------------------------- |
| English  | one, other                       |
| Spanish  | one, other                       |
| French   | one, other                       |
| German   | one, other                       |
| Russian  | one, few, many, other            |
| Arabic   | zero, one, two, few, many, other |
| Japanese | other (no plural forms)          |
| Chinese  | other (no plural forms)          |

### 5. Formatting

- Use sentence case for general text
- Use Title Case for headings/buttons if culturally appropriate
- Match the formality level of the original
- Consider text length (some languages expand 20-30%)

---

## Adding a New Language

### Step 1: Create Language Files

```bash
# Example: Adding French
mkdir -p src/locales/fr
cp src/locales/en/*.json src/locales/fr/
```

### Step 2: Translate Files

Edit each `.json` file, translating values only:

```json
// src/locales/fr/common.json
{
  "buttons": {
    "save": "Enregistrer",
    "cancel": "Annuler"
  }
}
```

### Step 3: Register Language

Edit `src/lib/i18n.ts`:

```typescript
// Add imports
import commonFr from "../locales/fr/common.json";
import connectionFr from "../locales/fr/connection.json";
// ... other namespaces

// Add to SUPPORTED_LANGUAGES
export const SUPPORTED_LANGUAGES = ["en", "es", "fr"] as const;

// Add to LANGUAGE_METADATA
export const LANGUAGE_METADATA = {
  en: { name: "English", nativeName: "English", dir: "ltr" },
  es: { name: "Spanish", nativeName: "Español", dir: "ltr" },
  fr: { name: "French", nativeName: "Français", dir: "ltr" },
};

// Add to resources
const resources = {
  en: {
    /* ... */
  },
  es: {
    /* ... */
  },
  fr: {
    common: commonFr,
    connection: connectionFr,
    // ... other namespaces
  },
};
```

### Step 4: Test

```bash
pnpm run tauri dev
# Switch language in Settings → Language
```

---

## Testing Translations

### Manual Testing

1. Start the app: `pnpm run tauri dev`
2. Go to Settings → Language
3. Switch to your language
4. Navigate through all screens
5. Check:
   - No missing translations (keys showing as fallback)
   - Text doesn't overflow containers
   - Plurals work correctly (test with 0, 1, 2, 5, 21)
   - Error messages display properly

### Automated Checks

```bash
# Extract new keys from code
pnpm run i18n:extract

# Check for missing translations
pnpm run i18n:check
```

---

## Common Issues

### Text Overflow

Some languages are longer. Solutions:

- Use shorter translations
- UI should handle overflow (CSS)
- Report if layout breaks

### Missing Context

If a translation is ambiguous, check:

- Where it's used in the UI
- Surrounding strings for context
- Ask in the PR/issue

### Plural Rules

Use correct plural categories for your language. Reference:
https://www.unicode.org/cldr/charts/44/supplemental/language_plural_rules.html

---

## Submitting Your Translation

1. Fork the repository
2. Create a branch: `git checkout -b i18n/add-french`
3. Make your changes
4. Test thoroughly
5. Submit a PR with:
   - Language code and name
   - Percentage complete (if partial)
   - Any notes on translation choices

---

## Questions?

- Open an issue with the `i18n` label
- Join our Discord (link in README)
- Email: translations@kno.dev

Thank you for helping make Kno accessible to more users!
