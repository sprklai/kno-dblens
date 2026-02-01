import { open } from "@tauri-apps/plugin-dialog";
import { useState } from "react";

import type { SshConfig } from "@/types/workspace";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  FolderOpen,
  Loader2,
} from "@/lib/icons";

interface SshTunnelConfigProps {
  enabled: boolean;
  config?: SshConfig;
  onChange: (config: SshConfig | undefined) => void;
  onTestConnection?: () => Promise<void>;
}

type AuthMethod = "password" | "privateKey";

export function SshTunnelConfig({
  enabled,
  config,
  onChange,
  onTestConnection,
}: SshTunnelConfigProps) {
  const [isOpen, setIsOpen] = useState(enabled);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [showSshPassword, setShowSshPassword] = useState(false);
  const [showSshPassphrase, setShowSshPassphrase] = useState(false);

  // Local state for form fields
  const [sshHost, setSshHost] = useState(config?.host || "");
  const [sshPort, setSshPort] = useState(config?.port?.toString() || "22");
  const [sshUsername, setSshUsername] = useState(config?.username || "");
  const [authMethod, setAuthMethod] = useState<AuthMethod>(
    config?.auth.type === "PrivateKey" ? "privateKey" : "password"
  );
  const [password, setPassword] = useState(
    config?.auth.type === "Password" ? config.auth.password : ""
  );
  const [keyPath, setKeyPath] = useState(
    config?.auth.type === "PrivateKey" ? config.auth.key_path : ""
  );
  const [passphrase, setPassphrase] = useState(
    config?.auth.type === "PrivateKey" ? config.auth.passphrase || "" : ""
  );

  // Update parent when any field changes
  const updateConfig = (
    updates: Partial<{
      host: string;
      port: string;
      username: string;
      authMethod: AuthMethod;
      password: string;
      keyPath: string;
      passphrase: string;
    }>
  ) => {
    const newHost = updates.host ?? sshHost;
    const newPort = updates.port ?? sshPort;
    const newUsername = updates.username ?? sshUsername;
    const newAuthMethod = updates.authMethod ?? authMethod;
    const newPassword = updates.password ?? password;
    const newKeyPath = updates.keyPath ?? keyPath;
    const newPassphrase = updates.passphrase ?? passphrase;

    if (!enabled || !newHost || !newPort || !newUsername) {
      onChange(undefined);
      return;
    }

    const auth =
      newAuthMethod === "password"
        ? { type: "Password" as const, password: newPassword }
        : {
            type: "PrivateKey" as const,
            key_path: newKeyPath,
            passphrase: newPassphrase || undefined,
          };

    onChange({
      host: newHost,
      port: Number.parseInt(newPort, 10),
      username: newUsername,
      auth,
    });
  };

  const handleTestConnection = async () => {
    if (!onTestConnection) return;

    setIsTesting(true);
    setTestResult(null);

    try {
      await onTestConnection();
      setTestResult({
        success: true,
        message: "SSH connection successful",
      });
    } catch (error) {
      setTestResult({
        success: false,
        message: error instanceof Error ? error.message : "Connection failed",
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleBrowseKeyFile = async () => {
    try {
      const selected = await open({
        multiple: false,
        directory: false,
        title: "Select SSH Private Key",
        filters: [
          {
            name: "SSH Keys",
            extensions: ["", "pem", "key", "ppk"],
          },
        ],
      });

      if (selected && typeof selected === "string") {
        setKeyPath(selected);
        updateConfig({ keyPath: selected });
      }
    } catch (error) {
      console.error("Failed to open file picker:", error);
    }
  };

  if (!enabled) {
    return null;
  }

  return (
    <Collapsible
      className="w-full space-y-2"
      onOpenChange={setIsOpen}
      open={isOpen}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-semibold">SSH Tunnel Configuration</h4>
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-900 dark:text-blue-300">
            Optional
          </span>
        </div>
        <CollapsibleTrigger className="h-8 w-8 rounded-md p-0 hover:bg-accent">
          <ChevronDown
            className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
          <span className="sr-only">Toggle SSH configuration</span>
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent className="space-y-3">
        <div className="grid gap-3 rounded-md border p-3">
          {/* SSH Host */}
          <div className="grid gap-1.5">
            <Label htmlFor="ssh-host">SSH Server Host</Label>
            <Input
              id="ssh-host"
              placeholder="ssh.example.com"
              type="text"
              value={sshHost}
              onChange={(e) => {
                setSshHost(e.target.value);
                updateConfig({ host: e.target.value });
              }}
            />
          </div>

          {/* SSH Port and Username */}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ssh-port">Port</Label>
              <Input
                defaultValue="22"
                id="ssh-port"
                placeholder="22"
                type="number"
                value={sshPort}
                onChange={(e) => {
                  setSshPort(e.target.value);
                  updateConfig({ port: e.target.value });
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ssh-username">Username</Label>
              <Input
                id="ssh-username"
                placeholder="user"
                type="text"
                value={sshUsername}
                onChange={(e) => {
                  setSshUsername(e.target.value);
                  updateConfig({ username: e.target.value });
                }}
              />
            </div>
          </div>

          {/* Authentication Method */}
          <div className="grid gap-1.5">
            <Label htmlFor="auth-method">Authentication Method</Label>
            <Select
              options={[
                { value: "password", label: "Password" },
                { value: "privateKey", label: "Private Key" },
              ]}
              placeholder="Select authentication method"
              value={authMethod}
              onValueChange={(value: AuthMethod) => {
                setAuthMethod(value);
                updateConfig({ authMethod: value });
              }}
            />
          </div>

          {/* Password Authentication */}
          {authMethod === "password" && (
            <div className="grid gap-1.5">
              <Label htmlFor="ssh-password">SSH Password</Label>
              <div className="relative">
                <Input
                  id="ssh-password"
                  placeholder="Enter SSH password"
                  type={showSshPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    updateConfig({ password: e.target.value });
                  }}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                  onClick={() => setShowSshPassword(!showSshPassword)}
                  tabIndex={-1}
                >
                  {showSshPassword ? (
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Your password will be stored securely in the system keyring
              </p>
            </div>
          )}

          {/* Private Key Authentication */}
          {authMethod === "privateKey" && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="ssh-key-path">Private Key File</Label>
                <div className="flex gap-2">
                  <Input
                    id="ssh-key-path"
                    placeholder="/path/to/private/key"
                    readOnly
                    type="text"
                    value={keyPath}
                  />
                  <Button
                    size="icon"
                    type="button"
                    variant="outline"
                    onClick={handleBrowseKeyFile}
                  >
                    <FolderOpen className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="ssh-passphrase">
                  Passphrase (if key is encrypted)
                </Label>
                <div className="relative">
                  <Input
                    id="ssh-passphrase"
                    placeholder="Enter passphrase (optional)"
                    type={showSshPassphrase ? "text" : "password"}
                    value={passphrase}
                    onChange={(e) => {
                      setPassphrase(e.target.value);
                      updateConfig({ passphrase: e.target.value });
                    }}
                    className="pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                    onClick={() => setShowSshPassphrase(!showSshPassphrase)}
                    tabIndex={-1}
                  >
                    {showSshPassphrase ? (
                      <EyeOff className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <Eye className="h-4 w-4 text-muted-foreground" />
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Leave empty if your private key is not encrypted
                </p>
              </div>
            </>
          )}

          {/* Test SSH Connection Button */}
          {onTestConnection && (
            <div className="flex flex-col gap-2">
              <Button
                className="w-full"
                disabled={isTesting || !sshHost || !sshUsername}
                type="button"
                variant="outline"
                onClick={handleTestConnection}
              >
                {isTesting && <Loader2 className="h-4 w-4 animate-spin" />}
                Test SSH Connection
              </Button>

              {testResult && (
                <div className="flex items-center gap-2 rounded-md border p-3 text-sm">
                  {testResult.success ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <span className="text-green-600">
                        {testResult.message}
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-4 w-4 text-destructive" />
                      <span className="text-destructive">
                        {testResult.message}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
