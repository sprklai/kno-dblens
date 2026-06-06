import { Check, Globe } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import {
  changeLanguage,
  getCurrentLanguage,
  LANGUAGE_METADATA,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/i18n";

interface LanguageSelectorProps {
  /** Show as inline selector without dropdown */
  variant?: "dropdown" | "inline";
  /** Additional class name */
  className?: string;
}

/**
 * Language selector component for switching the app's interface language.
 *
 * @example
 * ```tsx
 * // Dropdown variant (default) - good for header/toolbar
 * <LanguageSelector />
 *
 * // Inline variant - good for settings page
 * <LanguageSelector variant="inline" />
 * ```
 */
export function LanguageSelector({
  variant = "dropdown",
  className,
}: LanguageSelectorProps) {
  const { t } = useTranslation("settings");
  const currentLanguage = getCurrentLanguage();

  const handleLanguageChange = async (language: SupportedLanguage) => {
    await changeLanguage(language);
  };

  if (variant === "inline") {
    return (
      <div className={className}>
        <Label className="text-sm font-medium mb-2 block">
          {t("language.selectLanguage")}
        </Label>
        <p className="text-xs text-muted-foreground mb-3">
          {t("language.selectLanguageDescription")}
        </p>
        <div className="flex flex-wrap gap-2">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const metadata = LANGUAGE_METADATA[lang];
            const isActive = lang === currentLanguage;

            return (
              <Button
                key={lang}
                variant={isActive ? "default" : "outline"}
                size="sm"
                onClick={() => handleLanguageChange(lang)}
                className="min-w-24"
              >
                {isActive && <Check className="mr-1.5 h-3.5 w-3.5" />}
                {metadata.nativeName}
              </Button>
            );
          })}
        </div>
      </div>
    );
  }

  // Dropdown variant
  const currentMetadata = LANGUAGE_METADATA[currentLanguage];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className={className}>
          <Globe className="h-4 w-4 mr-1.5" />
          <span>{currentMetadata.nativeName}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {SUPPORTED_LANGUAGES.map((lang) => {
          const metadata = LANGUAGE_METADATA[lang];
          const isActive = lang === currentLanguage;

          return (
            <DropdownMenuItem
              key={lang}
              onClick={() => handleLanguageChange(lang)}
              className="flex items-center justify-between min-w-32"
            >
              <span>{metadata.nativeName}</span>
              {isActive && <Check className="h-4 w-4 ml-2" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Language settings section for the settings page.
 * Includes description and uses inline variant.
 */
export function LanguageSettingsSection() {
  const { t } = useTranslation("settings");

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-medium">{t("language.title")}</h3>
        <p className="text-sm text-muted-foreground">
          {t("language.selectLanguageDescription")}
        </p>
      </div>
      <LanguageSelector variant="inline" />
    </div>
  );
}
