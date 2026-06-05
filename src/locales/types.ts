import type chatEn from "./en/chat.json";
import type commonEn from "./en/common.json";
import type connectionEn from "./en/connection.json";
import type errorsEn from "./en/errors.json";
import type onboardingEn from "./en/onboarding.json";
import type queryEn from "./en/query.json";
import type schemaEn from "./en/schema.json";
import type settingsEn from "./en/settings.json";
import type workspaceEn from "./en/workspace.json";

// Type definitions for each namespace
export type CommonTranslations = typeof commonEn;
export type ConnectionTranslations = typeof connectionEn;
export type WorkspaceTranslations = typeof workspaceEn;
export type OnboardingTranslations = typeof onboardingEn;
export type SettingsTranslations = typeof settingsEn;
export type SchemaTranslations = typeof schemaEn;
export type QueryTranslations = typeof queryEn;
export type ChatTranslations = typeof chatEn;
export type ErrorsTranslations = typeof errorsEn;

// Combined resources type
export interface Resources {
  common: CommonTranslations;
  connection: ConnectionTranslations;
  workspace: WorkspaceTranslations;
  onboarding: OnboardingTranslations;
  settings: SettingsTranslations;
  schema: SchemaTranslations;
  query: QueryTranslations;
  chat: ChatTranslations;
  errors: ErrorsTranslations;
}

// Extend react-i18next types for type-safe translations
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: Resources;
  }
}

// Helper type to get nested keys from translation object
type NestedKeyOf<ObjectType extends object> = {
  [Key in keyof ObjectType & (string | number)]: ObjectType[Key] extends object
    ? `${Key}` | `${Key}.${NestedKeyOf<ObjectType[Key]>}`
    : `${Key}`;
}[keyof ObjectType & (string | number)];

// Translation key types for each namespace
export type CommonKey = NestedKeyOf<CommonTranslations>;
export type ConnectionKey = NestedKeyOf<ConnectionTranslations>;
export type WorkspaceKey = NestedKeyOf<WorkspaceTranslations>;
export type OnboardingKey = NestedKeyOf<OnboardingTranslations>;
export type SettingsKey = NestedKeyOf<SettingsTranslations>;
export type SchemaKey = NestedKeyOf<SchemaTranslations>;
export type QueryKey = NestedKeyOf<QueryTranslations>;
export type ChatKey = NestedKeyOf<ChatTranslations>;
export type ErrorsKey = NestedKeyOf<ErrorsTranslations>;

// Namespace to key mapping
export interface NamespaceKeyMap {
  common: CommonKey;
  connection: ConnectionKey;
  workspace: WorkspaceKey;
  onboarding: OnboardingKey;
  settings: SettingsKey;
  schema: SchemaKey;
  query: QueryKey;
  chat: ChatKey;
  errors: ErrorsKey;
}
