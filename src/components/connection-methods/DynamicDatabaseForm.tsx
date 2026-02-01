import { type ReactNode, useState } from "react";

import type {
  ConnectionFieldType,
  DatabaseType,
} from "@/types/database-registry";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { supportsConnectionString } from "@/lib/connection-string-utils";
import { Eye, EyeOff } from "@/lib/icons";
import { DATABASE_REGISTRY } from "@/types/database-registry";

/** Input mode for connection forms */
export type ConnectionInputMode = "connection-string" | "fields";

interface DynamicDatabaseFormProps {
  databaseType: DatabaseType;
  config: Record<string, unknown>;
  onChange: (config: Record<string, unknown>) => void;
  errors?: Record<string, string>;
  /** Optional custom field renderers for specialized UI components */
  customFieldRenderers?: Record<
    string,
    (props: {
      value: unknown;
      onChange: (value: unknown) => void;
      error?: string;
    }) => React.ReactNode
  >;
  /** Optional file picker handler for file type fields */
  onFilePick?: (field: {
    name: string;
    accept?: string;
  }) => Promise<string | null>;
  /** Initial input mode (defaults to "fields") */
  defaultInputMode?: ConnectionInputMode;
  /** Callback when input mode changes */
  onInputModeChange?: (mode: ConnectionInputMode) => void;
}

/**
 * Dynamic database configuration form that renders fields based on registry metadata.
 *
 * This component is database-agnostic - adding a new database type requires only
 * adding metadata to DATABASE_REGISTRY, with no UI code changes.
 */
export function DynamicDatabaseForm({
  databaseType,
  config,
  onChange,
  errors = {},
  customFieldRenderers,
  onFilePick,
  defaultInputMode = "fields",
  onInputModeChange,
}: DynamicDatabaseFormProps) {
  const metadata = DATABASE_REGISTRY[databaseType];
  const [showPassword, setShowPassword] = useState(false);
  const [inputMode, setInputMode] =
    useState<ConnectionInputMode>(defaultInputMode);

  // Check if this database type supports connection strings
  const hasConnectionStringSupport = supportsConnectionString(databaseType);

  // Handle input mode change
  const handleInputModeChange = (mode: ConnectionInputMode) => {
    setInputMode(mode);
    onInputModeChange?.(mode);
  };

  if (metadata.fields.length === 0) {
    return (
      <div className="text-destructive">No fields found for {databaseType}</div>
    );
  }

  const renderField = (field: {
    name: string;
    label: string;
    type: ConnectionFieldType;
    required?: boolean;
    default?: unknown;
    placeholder?: string;
    options?: string[];
    accept?: string;
    helperText?: string;
    pattern?: string;
  }) => {
    const value = config[field.name] ?? field.default ?? "";
    const error = errors[field.name];

    // Ensure number values are properly typed for inputs
    const getInputValue = (
      fieldType: ConnectionFieldType,
      val: unknown
    ): string | number | undefined | boolean => {
      if (fieldType === "number") {
        return val === "" ? undefined : Number(val);
      }
      if (fieldType === "boolean") {
        return Boolean(val);
      }
      return String(val ?? "");
    };

    const handleChange = (newValue: unknown) => {
      onChange({ ...config, [field.name]: newValue });
    };

    // Check for custom renderer first
    if (customFieldRenderers?.[field.name]) {
      const CustomRenderer = customFieldRenderers[field.name];
      return (
        <div key={field.name} className="space-y-1">
          <Label>
            {field.label}
            {field.required && <span className="text-destructive">*</span>}
          </Label>
          {CustomRenderer({ value, onChange: handleChange, error })}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {field.helperText && (
            <p className="text-xs text-muted-foreground">{field.helperText}</p>
          )}
        </div>
      );
    }

    // File input type
    if (field.type === "file") {
      // If custom file picker is provided, use a text input with browse button
      if (onFilePick) {
        return (
          <div key={field.name} className="space-y-1">
            <Label htmlFor={field.name}>
              {field.label}
              {field.required && <span className="text-destructive">*</span>}
            </Label>
            <div className="flex gap-2">
              <Input
                id={field.name}
                placeholder={`Select ${field.label.toLowerCase()}...`}
                readOnly
                type="text"
                value={String(value)}
                className={error ? "border-destructive" : ""}
              />
              <Button
                disabled={false}
                size="default"
                type="button"
                variant="outline"
                onClick={async () => {
                  const path = await onFilePick({
                    name: field.name,
                    accept: field.accept,
                  });
                  if (path) {
                    handleChange(path);
                  }
                }}
              >
                Browse
              </Button>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {field.helperText && (
              <p className="text-xs text-muted-foreground">
                {field.helperText}
              </p>
            )}
          </div>
        );
      }

      // Default HTML file input (fallback)
      return (
        <div key={field.name} className="space-y-1">
          <Label htmlFor={field.name}>
            {field.label}
            {field.required && <span className="text-destructive">*</span>}
          </Label>
          <Input
            id={field.name}
            type="file"
            accept={field.accept}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleChange(
                  (file as unknown as { path: string }).path || file.name
                );
              }
            }}
            className={error ? "border-destructive" : ""}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          {field.helperText && (
            <p className="text-xs text-muted-foreground">{field.helperText}</p>
          )}
        </div>
      );
    }

    // Boolean/switch type
    if (field.type === "boolean") {
      return (
        <div key={field.name} className="space-y-1">
          <div className="flex items-center gap-2">
            <input
              checked={Boolean(value)}
              className="h-4 w-4"
              id={field.name}
              type="checkbox"
              onChange={(e) => handleChange(e.target.checked)}
            />
            <Label className="cursor-pointer" htmlFor={field.name}>
              {field.label}
            </Label>
          </div>
          {field.helperText && (
            <p className="text-xs text-muted-foreground">{field.helperText}</p>
          )}
        </div>
      );
    }

    // Select/dropdown type
    if (field.type === "select" && field.options) {
      return (
        <div key={field.name} className="space-y-1">
          <Label htmlFor={field.name}>
            {field.label}
            {field.required && <span className="text-destructive">*</span>}
          </Label>
          <Select
            options={field.options.map((opt) => ({ value: opt, label: opt }))}
            placeholder={`Select ${field.label.toLowerCase()}`}
            value={String(value)}
            onValueChange={(val) => handleChange(val)}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          {field.helperText && (
            <p className="text-xs text-muted-foreground">{field.helperText}</p>
          )}
        </div>
      );
    }

    // Textarea type
    if (field.type === "textarea") {
      return (
        <div key={field.name} className="space-y-1">
          <Label htmlFor={field.name}>
            {field.label}
            {field.required && <span className="text-destructive">*</span>}
          </Label>
          <textarea
            className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            id={field.name}
            placeholder={field.placeholder}
            value={String(value)}
            onChange={(e) => handleChange(e.target.value)}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          {field.helperText && (
            <p className="text-xs text-muted-foreground">{field.helperText}</p>
          )}
        </div>
      );
    }

    // Password input type (with show/hide toggle)
    if (field.type === "password") {
      return (
        <div key={field.name} className="space-y-1">
          <Label htmlFor={field.name}>
            {field.label}
            {field.required && <span className="text-destructive">*</span>}
          </Label>
          <div className="relative">
            <Input
              id={field.name}
              placeholder={field.placeholder}
              type={showPassword ? "text" : "password"}
              value={String(value)}
              onChange={(e) => handleChange(e.target.value)}
              className="pr-10"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
              onClick={() => setShowPassword(!showPassword)}
              tabIndex={-1}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4 text-muted-foreground" />
              ) : (
                <Eye className="h-4 w-4 text-muted-foreground" />
              )}
            </Button>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {field.helperText && (
            <p className="text-xs text-muted-foreground">{field.helperText}</p>
          )}
        </div>
      );
    }

    // Number input type
    if (field.type === "number") {
      const numValue = getInputValue("number", value);
      return (
        <div key={field.name} className="space-y-1">
          <Label htmlFor={field.name}>
            {field.label}
            {field.required && <span className="text-destructive">*</span>}
          </Label>
          <Input
            id={field.name}
            placeholder={field.placeholder}
            type="number"
            value={numValue === undefined ? "" : String(numValue)}
            onChange={(e) =>
              handleChange(
                e.target.value === ""
                  ? undefined
                  : Number.parseFloat(e.target.value)
              )
            }
            className={error ? "border-destructive" : ""}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          {field.helperText && (
            <p className="text-xs text-muted-foreground">{field.helperText}</p>
          )}
        </div>
      );
    }

    // Default: text input type
    return (
      <div key={field.name} className="space-y-1">
        <Label htmlFor={field.name}>
          {field.label}
          {field.required && <span className="text-destructive">*</span>}
        </Label>
        <Input
          id={field.name}
          placeholder={field.placeholder}
          type="text"
          value={String(value)}
          onChange={(e) => handleChange(e.target.value)}
          className={error ? "border-destructive" : ""}
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
        {field.helperText && (
          <p className="text-xs text-muted-foreground">{field.helperText}</p>
        )}
      </div>
    );
  };

  // Group fields into grid layouts for better UX
  const fieldGroups: ReactNode[] = [];
  const allFields = metadata.fields;

  // Filter fields based on input mode
  const fields =
    hasConnectionStringSupport && inputMode === "connection-string"
      ? allFields.filter((f) => f.name === "connection_string")
      : allFields.filter((f) => f.name !== "connection_string");

  // For network databases, group host/port together
  if (metadata.connectionMode === "network") {
    // In connection-string mode, just render the connection string field
    if (inputMode === "connection-string" && hasConnectionStringSupport) {
      const connectionStringField = fields.find(
        (f) => f.name === "connection_string"
      );
      if (connectionStringField) {
        fieldGroups.push(renderField(connectionStringField));
      }
    } else {
      // Fields mode: render individual fields
      const hostField = fields.find((f) => f.name === "host");
      const portField = fields.find((f) => f.name === "port");

      if (hostField && portField) {
        fieldGroups.push(
          <div key="host-port" className="grid grid-cols-2 gap-4">
            {renderField(hostField)}
            {renderField(portField)}
          </div>
        );
      }

      // Render remaining fields (except host/port and ssh_tunnel)
      const remainingFields = fields.filter(
        (f) =>
          f.name !== "host" &&
          f.name !== "port" &&
          f.name !== "ssh_tunnel" &&
          f.name !== "connection_string"
      );

      // Group username/password together if both exist
      const usernameField = remainingFields.find((f) => f.name === "username");
      const passwordField = remainingFields.find((f) => f.name === "password");

      if (usernameField && passwordField) {
        fieldGroups.push(
          <div key="username-password" className="grid grid-cols-2 gap-4">
            {renderField(usernameField)}
            {renderField(passwordField)}
          </div>
        );
      }

      // Render other fields individually
      remainingFields
        .filter((f) => f.name !== "username" && f.name !== "password")
        .forEach((field) => {
          fieldGroups.push(renderField(field));
        });
    }
  } else {
    // For file-based databases, render all fields individually
    fields.forEach((field) => {
      fieldGroups.push(renderField(field));
    });
  }

  // Render the mode toggle for databases that support connection strings
  const modeToggle = hasConnectionStringSupport && (
    <div className="mb-2 flex items-center justify-end">
      <button
        type="button"
        className="text-xs text-orange-500 hover:text-orange-600 dark:text-orange-400 dark:hover:text-orange-300 transition-colors"
        onClick={() =>
          handleInputModeChange(
            inputMode === "fields" ? "connection-string" : "fields"
          )
        }
      >
        {inputMode === "fields" ? "Use connection string" : "Use form fields"}
      </button>
    </div>
  );

  return (
    <div className="space-y-3">
      {modeToggle}
      {fieldGroups}
    </div>
  );
}
