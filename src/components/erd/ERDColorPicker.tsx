/**
 * ERD Color Picker Component
 *
 * A simple color input with preset palette and preview swatch.
 * Supports HSL color strings commonly used in Tailwind/shadcn.
 */

import { useId } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Preset colors for quick selection.
 * These are chosen to work well in both light and dark modes.
 */
const PRESET_COLORS = [
  { label: "Blue", value: "hsl(217 90% 60%)" },
  { label: "Green", value: "hsl(142 70% 45%)" },
  { label: "Purple", value: "hsl(280 70% 60%)" },
  { label: "Orange", value: "hsl(25 90% 55%)" },
  { label: "Red", value: "hsl(0 70% 55%)" },
  { label: "Cyan", value: "hsl(190 80% 50%)" },
  { label: "Yellow", value: "hsl(45 90% 50%)" },
  { label: "Pink", value: "hsl(330 70% 60%)" },
];

interface ERDColorPickerProps {
  /** Current color value (HSL string) */
  value: string;
  /** Callback when color changes */
  onChange: (color: string) => void;
  /** Label for the color picker */
  label?: string;
  /** Additional CSS classes */
  className?: string;
}

/**
 * Convert HSL string to hex for the native color input.
 * Handles both "hsl(h s% l%)" and "hsl(var(--name))" formats.
 */
function hslToHex(hsl: string): string {
  // Handle CSS variable format - return a default color
  if (hsl.includes("var(--")) {
    return "#3b82f6"; // Default blue
  }

  // Parse "hsl(h s% l%)" format
  const match = hsl.match(/hsl\((\d+)\s+(\d+)%?\s+(\d+)%?\)/);
  if (!match) {
    return "#3b82f6";
  }

  const h = Number.parseInt(match[1], 10);
  const s = Number.parseInt(match[2], 10) / 100;
  const l = Number.parseInt(match[3], 10) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h >= 0 && h < 60) {
    r = c;
    g = x;
  } else if (h >= 60 && h < 120) {
    r = x;
    g = c;
  } else if (h >= 120 && h < 180) {
    g = c;
    b = x;
  } else if (h >= 180 && h < 240) {
    g = x;
    b = c;
  } else if (h >= 240 && h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (n: number) => {
    const hex = Math.round((n + m) * 255).toString(16);
    return hex.length === 1 ? `0${hex}` : hex;
  };

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Convert hex color to HSL string.
 */
function hexToHsl(hex: string): string {
  // Remove # if present
  const cleanHex = hex.replace("#", "");

  const r = Number.parseInt(cleanHex.slice(0, 2), 16) / 255;
  const g = Number.parseInt(cleanHex.slice(2, 4), 16) / 255;
  const b = Number.parseInt(cleanHex.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    if (max === r) {
      h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    } else if (max === g) {
      h = ((b - r) / d + 2) * 60;
    } else {
      h = ((r - g) / d + 4) * 60;
    }
  }

  return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
}

export function ERDColorPicker({
  value,
  onChange,
  label,
  className,
}: ERDColorPickerProps) {
  const inputId = useId();
  const hexValue = hslToHex(value);

  const handleColorInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hslValue = hexToHsl(e.target.value);
    onChange(hslValue);
  };

  const handlePresetClick = (presetColor: string) => {
    onChange(presetColor);
  };

  return (
    <div className={cn("space-y-2", className)}>
      {label && (
        <Label htmlFor={inputId} className="text-sm font-medium">
          {label}
        </Label>
      )}

      <div className="flex items-center gap-2">
        {/* Color preview swatch and native input */}
        <div className="relative">
          <div
            className="h-8 w-8 rounded-md border border-border shadow-sm"
            style={{ backgroundColor: hexValue }}
          />
          <input
            id={inputId}
            type="color"
            value={hexValue}
            onChange={handleColorInputChange}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={label || "Color picker"}
          />
        </div>

        {/* Preset color swatches */}
        <div className="flex flex-wrap gap-1">
          {PRESET_COLORS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handlePresetClick(preset.value)}
              className={cn(
                "h-6 w-6 rounded border transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1",
                hslToHex(value) === hslToHex(preset.value)
                  ? "border-primary ring-1 ring-primary"
                  : "border-border"
              )}
              style={{ backgroundColor: hslToHex(preset.value) }}
              title={preset.label}
              aria-label={`Select ${preset.label}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
