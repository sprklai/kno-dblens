// i18next-parser configuration
// Run: pnpm run i18n:extract

/** @type {import('i18next-parser').UserConfig} */
export default {
  // Context separator
  contextSeparator: "_",

  // Default namespace
  defaultNamespace: "common",

  // Default value for keys
  defaultValue: (locale, namespace, key) => {
    // Return key as default value for development
    return key;
  },

  // Indent in output JSON files
  indentation: 2,

  // Keep removed keys (set to false to remove unused keys)
  keepRemoved: false,

  // Key separator
  keySeparator: ".",

  // Lexers configuration
  lexers: {
    js: ["JsxLexer"],
    ts: ["JsxLexer"],
    jsx: ["JsxLexer"],
    tsx: ["JsxLexer"],
    default: ["JsxLexer"],
  },

  // Line ending
  lineEnding: "lf",

  // Supported locales
  locales: ["en", "es"],

  // Namespaces
  namespaceSeparator: ":",

  // Output path
  output: "src/locales/$LOCALE/$NAMESPACE.json",

  // Plural separator
  pluralSeparator: "_",

  // Source files to scan
  input: ["src/**/*.{ts,tsx}", "!src/**/*.test.{ts,tsx}", "!src/**/*.d.ts"],

  // Sort keys in output
  sort: true,

  // Skip default values
  skipDefaultValues: false,

  // Use keys as default values
  useKeysAsDefaultValue: false,

  // Verbose output
  verbose: false,

  // Fail on warnings
  failOnWarnings: false,

  // Custom transform for HTML entities
  customValueTemplate: null,

  // Reset default value locale
  resetDefaultValueLocale: null,

  // i18next options
  i18nextOptions: {
    compatibilityJSON: "v4",
  },

  // JSX-specific options
  createOldCatalogs: false,

  // Extract functions - specify which function calls to extract
  transKeepBasicHtmlNodesFor: ["br", "strong", "i", "p", "code"],

  // Regex patterns for translation functions
  // Note: These are auto-detected from useTranslation and t()
};
