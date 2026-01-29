import { Database, Network, Shield } from "lucide-react";

import type {
  ConnectionMethodType,
  DatabaseType,
} from "@/types/database-registry";

import { Button } from "@/components/ui/button";
import { DATABASE_REGISTRY } from "@/types/database-registry";

interface ConnectionMethodOption {
  id: ConnectionMethodType;
  label: string;
  description: string;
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

  console.log("ConnectionMethodSelector render:", {
    databaseType,
    supportedConnectionMethods: metadata.supportedConnectionMethods,
    selectedMethod,
  });

  // Filter and order connection methods based on database capabilities
  const getMethodOptions = (): ConnectionMethodOption[] => {
    const options: ConnectionMethodOption[] = [];

    for (const method of metadata.supportedConnectionMethods) {
      switch (method) {
        case "DirectTcp":
          options.push({
            id: method,
            label: "Direct Connection",
            description: "Connect directly to the database server",
            icon: <Network className="h-5 w-5" />,
          });
          break;
        case "SshTunnel":
          options.push({
            id: method,
            label: "SSH Tunnel",
            description: "Connect securely through an SSH bastion host",
            icon: <Shield className="h-5 w-5" />,
          });
          break;
        case "LocalFile":
          options.push({
            id: method,
            label: "Local File",
            description: "Connect to a local database file",
            icon: <Database className="h-5 w-5" />,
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
    <div className="space-y-3">
      <label className="text-sm font-medium">Connection Method</label>
      <div className="grid gap-3">
        {options.map((option) => (
          <Button
            key={option.id}
            variant={selectedMethod === option.id ? "default" : "outline"}
            className="h-auto justify-start px-4 py-3"
            disabled={disabled}
            onClick={() => onMethodChange(option.id)}
            type="button"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5">{option.icon}</div>
              <div className="text-left">
                <div className="font-medium">{option.label}</div>
                <div className="text-xs text-muted-foreground">
                  {option.description}
                </div>
              </div>
            </div>
          </Button>
        ))}
      </div>
    </div>
  );
}
