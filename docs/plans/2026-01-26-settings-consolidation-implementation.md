# Settings Consolidation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Consolidate two settings access points into a coherent UX with bottom-left full settings page and top-right AI quick access.

**Architecture:**

- Replace top-right Settings button with AI model quick access (Brain icon)
- Convert settings page to tabbed interface (AI + App Settings)
- Remove SettingsDialog modal, consolidate functionality into full page
- Leverage existing ProviderModelSelector and ModelSelector components

**Tech Stack:**

- React 19, TypeScript, TanStack Router
- Zustand stores (llmStore, workspaceStore, new appSettingsStore)
- Radix UI Tabs, shadcn/ui components
- Tauri 2 backend for secure storage

---

## Prerequisites

Read these files for context:

- `docs/plans/2026-01-26-settings-consolidation-design.md` - Complete design rationale
- `src/components/ai-elements/provider-model-selector.tsx` - Existing provider/model selector
- `src/components/ai-elements/model-selector.tsx` - Existing model selector dialog
- `src/routes/settings.tsx` - Current settings page structure
- `src/components/settings/AISettings.tsx` - Current AI settings implementation

---

## Task 1: Create App Settings Store

**Files:**

- Create: `src/stores/appSettingsStore.ts`

**Step 1: Write the store structure and TypeScript interfaces**

```typescript
// src/stores/appSettingsStore.ts
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface AppSettings {
  // Appearance
  theme: "light" | "dark" | "system";
  sidebarExpanded: boolean;

  // Behavior
  systemTray: boolean;
  launchAtLogin: boolean;

  // Notifications
  notificationsEnabled: boolean;

  // Privacy & Data
  cloudLlmEnabled: boolean;
  explanationVerbosity: "concise" | "standard" | "detailed";
}

interface AppSettingsActions {
  setTheme: (theme: AppSettings["theme"]) => void;
  setSidebarExpanded: (expanded: boolean) => void;
  setSystemTray: (enabled: boolean) => void;
  setLaunchAtLogin: (enabled: boolean) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setCloudLlmEnabled: (enabled: boolean) => void;
  setExplanationVerbosity: (
    verbosity: AppSettings["explanationVerbosity"]
  ) => void;
  resetSettings: () => void;
}

type AppSettingsStore = AppSettings & AppSettingsActions;

const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  sidebarExpanded: true,
  systemTray: true,
  launchAtLogin: false,
  notificationsEnabled: true,
  cloudLlmEnabled: true,
  explanationVerbosity: "standard",
};

export const useAppSettingsStore = create<AppSettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,

      setTheme: (theme) => set({ theme }),
      setSidebarExpanded: (sidebarExpanded) => set({ sidebarExpanded }),
      setSystemTray: (systemTray) => set({ systemTray }),
      setLaunchAtLogin: (launchAtLogin) => set({ launchAtLogin }),
      setNotificationsEnabled: (notificationsEnabled) =>
        set({ notificationsEnabled }),
      setCloudLlmEnabled: (cloudLlmEnabled) => set({ cloudLlmEnabled }),
      setExplanationVerbosity: (explanationVerbosity) =>
        set({ explanationVerbosity }),

      resetSettings: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: "app-settings-storage",
    }
  )
);
```

**Step 2: Verify TypeScript compilation**

Run: `pnpm run type-check`
Expected: No type errors

**Step 3: Commit**

```bash
git add src/stores/appSettingsStore.ts
git commit -m "feat: add app settings store with persistence

Add Zustand store for theme, behavior, notifications, and privacy settings.
Uses localStorage persistence via zustand persist middleware.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 2: Create AI Settings Tab Component

**Files:**

- Create: `src/components/settings/AISettingsTab.tsx`

**Step 1: Write the AI settings tab component**

```typescript
// src/components/settings/AISettingsTab.tsx
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { ProviderModelSelector } from '@/components/ai-elements/provider-model-selector';
import { useLLMStore } from '@/stores/llmStore';
import { useState } from 'react';

export function AISettingsTab() {
  const {
    providers,
    selectedProvider,
    selectedModel,
    setSelectedProvider,
    setSelectedModel,
    setApiKey,
  } = useLLMStore();

  const [apiKey, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  const handleApiKeyChange = (value: string) => {
    setApiKeyInput(value);
    // Debounce or explicit save could be added here
    if (value.length > 0) {
      setApiKey(value);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>AI Configuration</CardTitle>
        <CardDescription>
          Configure your AI provider and model settings
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Provider & Model Selection */}
        <div className="space-y-4">
          <Label>Provider & Model</Label>
          <ProviderModelSelector
            providers={providers}
            selectedProvider={selectedProvider}
            selectedModel={selectedModel}
            onProviderChange={setSelectedProvider}
            onModelChange={setSelectedModel}
          />
        </div>

        {/* API Key */}
        <div className="space-y-4">
          <Label htmlFor="api-key">API Key</Label>
          <div className="flex gap-2">
            <Input
              id="api-key"
              type={showApiKey ? 'text' : 'password'}
              placeholder="Enter your API key"
              value={apiKey}
              onChange={(e) => handleApiKeyChange(e.target.value)}
              className="flex-1"
            />
            <button
              type="button"
              onClick={() => setShowApiKey(!showApiKey)}
              className="px-3 py-2 text-sm border rounded hover:bg-muted"
            >
              {showApiKey ? 'Hide' : 'Show'}
            </button>
          </div>
          <p className="text-sm text-muted-foreground">
            Your API key is stored securely in your system keyring.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
```

**Step 2: Verify TypeScript compilation**

Run: `pnpm run type-check`
Expected: No type errors

**Step 3: Commit**

```bash
git add src/components/settings/AISettingsTab.tsx
git commit -m "feat: add AI settings tab component

Add dedicated component for AI configuration with provider/model
selector and API key input. Reuses existing ProviderModelSelector.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 3: Create App Settings Tab Component

**Files:**

- Create: `src/components/settings/AppSettingsTab.tsx`

**Step 1: Write the app settings tab component**

```typescript
// src/components/settings/AppSettingsTab.tsx
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { useAppSettingsStore } from '@/stores/appSettingsStore';
import { explanationStore } from '@/stores/explanationStore';
import { useQuery } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';

export function AppSettingsTab() {
  const {
    theme,
    setTheme,
    sidebarExpanded,
    setSidebarExpanded,
    systemTray,
    setSystemTray,
    launchAtLogin,
    setLaunchAtLogin,
    notificationsEnabled,
    setNotificationsEnabled,
    cloudLlmEnabled,
    setCloudLlmEnabled,
    explanationVerbosity,
    setExplanationVerbosity,
  } = useAppSettingsStore();

  // Query cache size
  const { data: cacheSize, refetch: refetchCacheSize } = useQuery({
    queryKey: ['cache-size'],
    queryFn: () => invoke<number>('get_cache_size_command'),
  });

  const handleClearCache = async () => {
    await invoke('clear_cache_command');
    refetchCacheSize();
  };

  const formatCacheSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-6">
      {/* Appearance Section */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Customize the look and feel</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="theme">Theme</Label>
              <p className="text-sm text-muted-foreground">Light, dark, or system theme</p>
            </div>
            <Select value={theme} onValueChange={(v: any) => setTheme(v)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
                <SelectItem value="system">System</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <Label>Sidebar Expanded</Label>
              <p className="text-sm text-muted-foreground">Show full sidebar by default</p>
            </div>
            <Switch checked={sidebarExpanded} onCheckedChange={setSidebarExpanded} />
          </div>
        </CardContent>
      </Card>

      {/* Behavior Section */}
      <Card>
        <CardHeader>
          <CardTitle>Behavior</CardTitle>
          <CardDescription>App startup and system integration</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label>System Tray</Label>
              <p className="text-sm text-muted-foreground">Minimize to system tray</p>
            </div>
            <Switch checked={systemTray} onCheckedChange={setSystemTray} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <Label>Launch at Login</Label>
              <p className="text-sm text-muted-foreground">Start app automatically</p>
            </div>
            <Switch checked={launchAtLogin} onCheckedChange={setLaunchAtLogin} />
          </div>
        </CardContent>
      </Card>

      {/* Notifications Section */}
      <Card>
        <CardHeader>
          <CardTitle>Notifications</CardTitle>
          <CardDescription>Manage app notifications</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <Label>Enable Notifications</Label>
              <p className="text-sm text-muted-foreground">Show notifications for events</p>
            </div>
            <Switch checked={notificationsEnabled} onCheckedChange={setNotificationsEnabled} />
          </div>
        </CardContent>
      </Card>

      {/* Privacy & Data Section */}
      <Card>
        <CardHeader>
          <CardTitle>Privacy & Data</CardTitle>
          <CardDescription>Control AI behavior and cached data</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label>Cloud LLM</Label>
              <p className="text-sm text-muted-foreground">Use cloud AI for explanations</p>
            </div>
            <Switch checked={cloudLlmEnabled} onCheckedChange={setCloudLlmEnabled} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="verbosity">Explanation Verbosity</Label>
              <p className="text-sm text-muted-foreground">Detail level for AI explanations</p>
            </div>
            <Select value={explanationVerbosity} onValueChange={(v: any) => setExplanationVerbosity(v)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="concise">Concise</SelectItem>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="detailed">Detailed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between border-t pt-4">
            <div>
              <Label>AI Explanation Cache</Label>
              <p className="text-sm text-muted-foreground">
                Current size: {cacheSize ? formatCacheSize(cacheSize) : 'Calculating...'}
              </p>
            </div>
            <Button variant="outline" onClick={handleClearCache}>
              Clear Cache
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

**Step 2: Verify TypeScript compilation**

Run: `pnpm run type-check`
Expected: No type errors

**Step 3: Commit**

```bash
git add src/components/settings/AppSettingsTab.tsx
git commit -m "feat: add app settings tab component

Add comprehensive app settings with appearance, behavior, notifications,
and privacy sections. Integrates with new appSettingsStore.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 4: Update Settings Page with Tabbed Layout

**Files:**

- Modify: `src/routes/settings.tsx`

**Step 1: Read current settings page structure**

Run: `cat src/routes/settings.tsx`
Note: Current structure, identify what to keep vs replace

**Step 2: Rewrite settings page with tabs**

```typescript
// src/routes/settings.tsx
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Sparkles, Settings as SettingsIcon } from 'lucide-react';
import { AISettingsTab } from '@/components/settings/AISettingsTab';
import { AppSettingsTab } from '@/components/settings/AppSettingsTab';

export default function SettingsPage() {
  return (
    <div className="container max-w-3xl py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground">
          Configure your application preferences and AI settings
        </p>
      </div>

      <Tabs defaultValue="ai" className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="ai">
            <Sparkles className="mr-2 h-4 w-4" />
            AI
          </TabsTrigger>
          <TabsTrigger value="app">
            <SettingsIcon className="mr-2 h-4 w-4" />
            App Settings
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ai" className="mt-6">
          <AISettingsTab />
        </TabsContent>

        <TabsContent value="app" className="mt-6">
          <AppSettingsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
```

**Step 3: Verify TypeScript compilation**

Run: `pnpm run type-check`
Expected: No type errors

**Step 4: Test in browser**

Run: `pnpm run tauri dev`
Navigate to `/settings`, verify tabs work and content renders

**Step 5: Commit**

```bash
git add src/routes/settings.tsx
git commit -m "feat: convert settings page to tabbed layout

Replace accordion-style settings with clean tabbed interface.
Two tabs: AI (provider/model/API key) and App Settings (everything else).

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 5: Create AI Model Quick Access Component

**Files:**

- Create: `src/components/ai/AIModelQuickAccess.tsx`

**Step 1: Write the quick access wrapper component**

```typescript
// src/components/ai/AIModelQuickAccess.tsx
import {
  ModelSelectorDialog,
  ModelSelectorContent,
  ModelSelector,
  ModelSelectorInput,
  ModelSelectorList,
  ModelSelectorGroup,
  ModelSelectorItem,
  ModelSelectorEmpty,
  ModelSelectorLogo,
  ModelSelectorName,
} from '@/components/ai-elements/model-selector';
import { useLLMStore } from '@/stores/llmStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { Brain } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AIModelQuickAccessProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AIModelQuickAccess({ open, onOpenChange }: AIModelQuickAccessProps) {
  const { providers, selectedModel, setSelectedModel } = useLLMStore();
  const { currentWorkspaceId, setWorkspaceModel } = useWorkspaceStore();

  // Group models by provider
  const groupedModels = providers?.reduce((acc, provider) => {
    acc[provider.id] = provider.models;
    return acc;
  }, {} as Record<string, any[]>);

  const handleModelSelect = (modelId: string) => {
    setSelectedModel(modelId);
    if (currentWorkspaceId) {
      setWorkspaceModel(currentWorkspaceId, modelId);
    }
    onOpenChange(false);
  };

  return (
    <ModelSelectorDialog open={open} onOpenChange={onOpenChange}>
      <ModelSelectorContent>
        <ModelSelector>
          <ModelSelectorInput placeholder="Search models..." />
          <ModelSelectorList>
            {groupedModels && Object.keys(groupedModels).length > 0 ? (
              Object.entries(groupedModels).map(([providerId, models]) => (
                <ModelSelectorGroup key={providerId} heading={providerId}>
                  {models.map((model) => (
                    <ModelSelectorItem
                      key={model.id}
                      value={model.id}
                      onSelect={() => handleModelSelect(model.id)}
                    >
                      <ModelSelectorLogo providerId={providerId} />
                      <ModelSelectorName>{model.name}</ModelSelectorName>
                    </ModelSelectorItem>
                  ))}
                </ModelSelectorGroup>
              ))
            ) : (
              <ModelSelectorEmpty>No models found</ModelSelectorEmpty>
            )}
          </ModelSelectorList>
        </ModelSelector>
      </ModelSelectorContent>
    </ModelSelectorDialog>
  );
}

export function AIModelQuickAccessTrigger({ onClick }: { onClick: () => void }) {
  const { selectedModel, providers } = useLLMStore();
  const currentModel = providers
    ?.flatMap((p) => p.models)
    .find((m) => m.id === selectedModel);

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={onClick}
      title="AI Model"
    >
      <Brain className="h-4 w-4" />
    </Button>
  );
}
```

**Step 2: Verify TypeScript compilation**

Run: `pnpm run type-check`
Expected: No type errors

**Step 3: Commit**

```bash
git add src/components/ai/AIModelQuickAccess.tsx
git commit -m "feat: add AI model quick access component

Add wrapper component for quick model switching dialog.
Exports dialog and trigger components for use in header.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 6: Update Root Layout to Use AI Quick Access

**Files:**

- Modify: `src/routes/__root.tsx`

**Step 1: Read current root layout**

Run: `head -150 src/routes/__root.tsx`
Note: Current Settings button and SettingsDialog usage

**Step 2: Replace Settings button with AI quick access**

Find the Settings button (around line 100-107) and SettingsDialog, replace with:

```typescript
// In imports section
import { AIModelQuickAccess, AIModelQuickAccessTrigger } from '@/components/ai/AIModelQuickAccess';

// In component
const [modelSelectorOpen, setModelSelectorOpen] = useState(false);

// In header JSX, replace Settings button with:
<AIModelQuickAccessTrigger onClick={() => setModelSelectorOpen(true)} />

// Remove SettingsDialog component, add:
<AIModelQuickAccess
  open={modelSelectorOpen}
  onOpenChange={setModelSelectorOpen}
/>
```

**Step 3: Verify TypeScript compilation**

Run: `pnpm run type-check`
Expected: No type errors

**Step 4: Test in browser**

Run: `pnpm run tauri dev`
Verify Brain icon opens model selector dialog

**Step 5: Commit**

```bash
git add src/routes/__root.tsx
git commit -m "feat: replace header settings button with AI quick access

Change top-right button from Settings gear to Brain icon.
Opens quick model selector dialog instead of settings modal.
Removes SettingsDialog component (functionality moved to /settings page).

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 7: Remove Deprecated SettingsDialog Component

**Files:**

- Delete: `src/components/SettingsDialog.tsx`

**Step 1: Verify no remaining imports**

Run: `grep -r "SettingsDialog" src/ --include="*.tsx" --include="*.ts"`
Expected: No results (or only in .gitignore files)

**Step 2: Remove the file**

Run: `rm src/components/SettingsDialog.tsx`

**Step 3: Verify TypeScript compilation**

Run: `pnpm run type-check`
Expected: No type errors

**Step 4: Commit**

```bash
git add src/components/SettingsDialog.tsx
git commit -m "refactor: remove deprecated SettingsDialog component

Settings functionality now consolidated into /settings page with
tabbed interface. No longer needed as a modal.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 8: Update Sidebar Constants (If Needed)

**Files:**

- Check: `src/constants/sidebar.ts`
- Check: `src/components/ui/sidebar.tsx`

**Step 1: Verify sidebar settings link**

Run: `grep -A5 -B5 "Settings" src/constants/sidebar.ts src/components/ui/sidebar.tsx`
Note: Current settings link implementation

**Step 2: Confirm no changes needed**

The sidebar Settings link should remain as-is (navigates to /settings).
If it opens a modal, change it to a router link.

Expected: Already using href="/settings", no changes needed

**Step 3: If changes were made, commit**

```bash
git add src/constants/sidebar.ts src/components/ui/sidebar.tsx
git commit -m "refactor: ensure sidebar settings link navigates to page

Confirm Settings link uses router navigation to /settings
instead of opening modal (if it was doing that).

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 9: Add Responsive Design Styles

**Files:**

- Modify: `src/routes/settings.tsx`

**Step 1: Add responsive container classes**

Update the container div:

```typescript
<div className="container max-w-3xl py-8 px-4 sm:px-6">
```

**Step 2: Add responsive tab list**

Update TabsList:

```typescript
<TabsList className="grid w-full grid-cols-2 mb-6">
```

**Step 3: Test responsive behavior**

Run: `pnpm run tauri dev`
Test at various viewport widths:

- Desktop (≥1024px): Centered with max-width
- Tablet (768-1023px): Full width with padding
- Mobile (<768px): Full width with smaller padding

**Step 4: Commit**

```bash
git add src/routes/settings.tsx
git commit -m "style: add responsive design to settings page

Improve mobile/tablet layout with proper padding and max-width.
Ensure tabs work well on touch devices.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 10: Integrate App Settings with Theme Provider

**Files:**

- Modify: Theme provider location (check for theme context/provider)

**Step 1: Find theme provider**

Run: `grep -r "ThemeProvider\|theme.*context\|theme.*provider" src/ --include="*.tsx" | head -20`

**Step 2: Connect appSettingsStore theme to theme provider**

This depends on your current theme implementation. Typically you'll:

```typescript
// In your root or theme provider component
import { useAppSettingsStore } from '@/stores/appSettingsStore';

function ThemeProvider({ children }) {
  const theme = useAppSettingsStore((state) => state.theme);

  useEffect(() => {
    // Apply theme to document/class
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    if (theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      root.classList.add(systemTheme);
    } else {
      root.classList.add(theme);
    }
  }, [theme]);

  return <>{children}</>;
}
```

**Step 3: Test theme switching**

Run: `pnpm run tauri dev`
Navigate to /settings, change theme, verify it applies

**Step 4: Commit**

```bash
git add [theme-provider-file]
git commit -m "feat: integrate app settings theme with theme provider

Connect appSettingsStore theme selection to actual theme application.
Supports light, dark, and system themes.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 11: Add Keyboard Shortcut for Model Selector

**Files:**

- Modify: `src/routes/__root.tsx` or create global keyboard hook

**Step 1: Add keyboard effect**

```typescript
import { useEffect } from "react";

// In __root.tsx component
useEffect(() => {
  const handleKeyDown = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      setModelSelectorOpen(true);
    }
  };

  window.addEventListener("keydown", handleKeyDown);
  return () => window.removeEventListener("keydown", handleKeyDown);
}, []);
```

**Step 2: Test keyboard shortcut**

Run: `pnpm run tauri dev`
Press Cmd+K (Mac) or Ctrl+K (Windows/Linux), verify dialog opens

**Step 3: Commit**

```bash
git add src/routes/__root.tsx
git commit -m "feat: add Cmd+K keyboard shortcut for model selector

Quick access to AI model selection from anywhere in the app.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 12: Write Integration Tests

**Files:**

- Create: `src/routes/__root__/settings.test.tsx`

**Step 1: Write test for settings page tabs**

```typescript
// src/routes/__root__/settings.test.tsx
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import SettingsPage from '@/routes/settings';

describe('Settings Page', () => {
  it('renders tab navigation', () => {
    render(<SettingsPage />);
    expect(screen.getByRole('tab', { name: /ai/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /app settings/i })).toBeInTheDocument();
  });

  it('renders AI tab content by default', () => {
    render(<SettingsPage />);
    expect(screen.getByText(/AI Configuration/i)).toBeInTheDocument();
  });

  it('switches to App Settings tab', async () => {
    render(<SettingsPage />);
    const appTab = screen.getByRole('tab', { name: /app settings/i });
    await userEvent.click(appTab);
    expect(screen.getByText(/Appearance/i)).toBeInTheDocument();
  });
});
```

**Step 2: Run tests**

Run: `pnpm run test`
Expected: All tests pass

**Step 3: Commit**

```bash
git add src/routes/__root__/settings.test.tsx
git add src/routes/settings.tsx  # Update with test IDs if needed
git commit -m "test: add integration tests for settings page

Test tab navigation and content rendering.
Verify AI and App Settings tabs work correctly.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 13: Final Testing and Verification

**Files:**

- Manual testing checklist

**Step 1: Complete testing checklist**

Run: `pnpm run tauri dev`

Verify each item:

- [ ] Bottom-left Settings gear navigates to /settings
- [ ] Settings page has two tabs: AI and App Settings
- [ ] AI tab shows provider/model selector and API key input
- [ ] App Settings tab shows all 4 sections (Appearance, Behavior, Notifications, Privacy)
- [ ] Top-right Brain icon opens model selector dialog
- [ ] Cmd+K keyboard shortcut opens model selector
- [ ] Model selection works and persists
- [ ] Theme switching applies immediately
- [ ] Cache clear button works and shows updated size
- [ ] All toggles (sidebar, system tray, etc.) work and persist
- [ ] Responsive design works on mobile (resize browser to <768px)
- [ ] No console errors
- [ ] TypeScript compilation passes

**Step 2: Run type check and lint**

Run: `pnpm run type-check && pnpm run lint`
Expected: No errors

**Step 3: Run tests**

Run: `pnpm run test`
Expected: All tests pass

**Step 4: Create final summary commit**

```bash
git add .
git commit -m "chore: final polish for settings consolidation

Complete implementation of consolidated settings UI.
All tests passing, responsive design verified.

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Summary

This implementation plan consolidates two settings access points into:

1. **Bottom-left Settings gear** → Full settings page with tabbed interface
   - AI tab: Provider, model, API key
   - App Settings tab: Appearance, behavior, notifications, privacy

2. **Top-right Brain icon** → Quick AI model selector dialog
   - Keyboard shortcut: Cmd+K
   - Fast model switching without leaving context

**Total tasks**: 13
**Estimated time**: 4-6 hours for an experienced developer
**Files created**: 4
**Files modified**: 4
**Files deleted**: 1

---

**Implementation complete when:**

- ✅ All tasks completed
- ✅ TypeScript compilation passes
- ✅ All tests pass
- ✅ Manual testing checklist verified
- ✅ No console errors in dev mode

**Next steps after implementation:**

1. User testing with real workflows
2. Analytics on which access points are used more
3. Iterate based on feedback
