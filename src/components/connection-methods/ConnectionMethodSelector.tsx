import type {
  ConnectionMethodType,
  DatabaseType,
} from "@/types/database-registry";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Database, Network, Shield } from "@/lib/icons";
import { DATABASE_REGISTRY } from "@/types/database-registry";

interface ConnectionMethodOption {
  id: ConnectionMethodType;
  label: string;
  icon: React.ReactNode;
}

interface ConnectionMethodSelectorProps {
  databaseType: DatabaseType;
  selectedMethod: ConnectionMethodType;
  onMethodChange: (method: ConnectionMethodType) => void;
  disabled?: boolean;
}

/**
 * Connection method selector that shows available methods for a database type.
 *
 * This component is database-agnostic - it reads available methods from
 * the database registry and displays them accordingly.
 */
export function ConnectionMethodSelector({
  databaseType,
  selectedMethod,
  onMethodChange,
  disabled = false,
}: ConnectionMethodSelectorProps) {
  const metadata = DATABASE_REGISTRY[databaseType];

  // Filter and order connection methods based on database capabilities
  const getMethodOptions = (): ConnectionMethodOption[] => {
    const options: ConnectionMethodOption[] = [];

    for (const method of metadata.supportedConnectionMethods) {
      switch (method) {
        case "DirectTcp":
          options.push({
            id: method,
            label: "Direct",
            icon: <Network className="h-3.5 w-3.5" />,
          });
          break;
        case "SshTunnel":
          options.push({
            id: method,
            label: "SSH Tunnel",
            icon: <Shield className="h-3.5 w-3.5" />,
          });
          break;
        case "LocalFile":
          options.push({
            id: method,
            label: "Local File",
            icon: <Database className="h-3.5 w-3.5" />,
          });
          break;
      }
    }

    return options;
  };

  const options = getMethodOptions();

  // If only one method is available, don't show the selector
  if (options.length === 1) {
    return null;
  }

  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">Connection Method</Label>
      <div className="flex gap-2">
        {options.map((option) => (
          <Button
            key={option.id}
            variant={selectedMethod === option.id ? "default" : "outline"}
            size="sm"
            className="flex-1 gap-1.5"
            disabled={disabled}
            onClick={() => onMethodChange(option.id)}
            type="button"
          >
            {option.icon}
            <span className="text-xs">{option.label}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}
