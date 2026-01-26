# Settings Consolidation Design

**Date**: 2026-01-26
**Status**: Design
**Author**: AI Design Session

---

## Overview

This document outlines the redesign of the settings UI to consolidate two separate settings access points into a coherent, user-friendly experience. The design establishes a clear separation between comprehensive configuration and quick access patterns.

---

## Problem Statement

### Current State

The application currently has **two settings buttons** with overlapping functionality:

1. **Top-Right Header** (`src/routes/__root.tsx:100-107`)
   - Opens `SettingsDialog` modal
   - Contains: AI Provider, Privacy, Cache settings
   - Accessible from all pages

2. **Bottom-Left Sidebar** (`src/components/ui/sidebar.tsx:176-180`)
   - Navigates to `/settings` full page
   - Contains: Appearance, Behavior, Notifications, AI Provider, Developer settings
   - Opens `AIProviderDialog` modal for AI configuration

### Issues

- **Duplicate AI settings**: Both access points provide AI configuration
- **Unclear purpose**: Users don't know which button to use for what
- **Modal vs page confusion**: Modal in header, page navigation in sidebar
- **Feature overlap**: SettingsDialog duplicates functionality from full settings page

---

## Design Goals

1. **Clear separation**: Distinguish between quick access and comprehensive configuration
2. **Reduced clutter**: Consolidate settings into logical groups
3. **Better responsive behavior**: Full-page approach adapts better to different screen sizes
4. **Component reuse**: Leverage existing components with minimal changes
5. **Maintainable**: Simple architecture that's easy to understand and modify

---

## Proposed Solution

### Two Distinct Access Points

| Location        | Component        | Purpose                     | Content                        |
| --------------- | ---------------- | --------------------------- | ------------------------------ |
| **Bottom-Left** | Settings gear    | Comprehensive configuration | Full settings page with 2 tabs |
| **Top-Right**   | Brain/Spark icon | Quick model switching       | AI model selector dialog only  |

---

## UI Structure

### Bottom-Left: Full Settings Page

**Navigation**: Router link to `/settings` (no change from current behavior)

**Tab Structure**:

```
┌─────────────────────────────────────────────────────────┐
│ Settings                                                 │
├─────────────────────────────────────────────────────────┤
│ [ AI ] [ App Settings ]                                  │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  Tab Content:                                            │
│  ┌────────────────────────────────────────────────────┐ │
│  │ AI Tab                                             │ │
│  │ - Provider & Model Selector                        │ │
│  │ - API Key Input                                    │ │
│  └────────────────────────────────────────────────────┘ │
│                                                          │
│  or                                                       │
│                                                          │
│  ┌────────────────────────────────────────────────────┐ │
│  │ App Settings Tab                                   │ │
│  │ - Appearance (theme, sidebar)                     │ │
│  │ - Behavior (system tray, launch at login)         │ │
│  │ - Notifications                                    │ │
│  │ - Privacy & Data (cloud LLM, verbosity, cache)    │ │
│  └────────────────────────────────────────────────────┘ │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

### Top-Right: AI Quick Access

**Icon Change**: `Settings` → `Brain` or `Spark` (lucide-react)
**Tooltip**: "AI Model" (not "Settings")
**Behavior**: Opens `ModelSelector` dialog for quick model switching
**Keyboard Shortcut**: `Cmd+K` (existing functionality preserved)

---

## Detailed Design

### AI Tab (Tab 1)

**Purpose**: AI provider and model configuration

**Components**:

```tsx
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
      <Input
        id="api-key"
        type="password"
        placeholder="Enter your API key"
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
      />
      <p className="text-sm text-muted-foreground">
        Your API key is stored securely in your system keyring.
      </p>
    </div>
  </CardContent>
</Card>
```

**Existing Component Reuse**:

- `ProviderModelSelector` from `src/components/ai-elements/provider-model-selector.tsx`
- Already handles cascading provider → model selection
- Wired to `llmStore` for state management

### App Settings Tab (Tab 2)

**Purpose**: All non-AI application settings

**Sections**:

#### 1. Appearance

- **Theme**: Select (Light, Dark, System)
- **Sidebar Expanded**: Switch (toggle default sidebar state)

#### 2. Behavior

- **System Tray**: Switch (minimize to tray)
- **Launch at Login**: Switch (auto-start)

#### 3. Notifications

- **Enable Notifications**: Switch

#### 4. Privacy & Data

- **Cloud LLM**: Switch (use cloud vs local inference)
- **Explanation Verbosity**: Select (Concise, Standard, Detailed)
- **AI Explanation Cache**: Display size + "Clear Cache" button

**Note**: Developer settings (logging, log level) removed from UI or hidden - evaluate usage frequency

---

## Component Changes

### Files to Modify

| File                                     | Current                                | New                                  | Action       |
| ---------------------------------------- | -------------------------------------- | ------------------------------------ | ------------ |
| `src/routes/__root.tsx`                  | Settings button → SettingsDialog modal | Brain button → ModelSelector dialog  | **Modify**   |
| `src/routes/settings.tsx`                | Single page with accordions            | Tabbed interface (AI, App Settings)  | **Modify**   |
| `src/components/ui/sidebar.tsx`          | Settings link (working)                | Settings link (no change)            | **Keep**     |
| `src/constants/sidebar.ts`               | Settings item definition               | Settings item definition (no change) | **Keep**     |
| `src/components/settings/AISettings.tsx` | Existing AI settings component         | May be deprecated or integrated      | **Evaluate** |
| `src/components/SettingsDialog.tsx`      | Modal dialog component                 | **Remove** (functionality moved)     | **Delete**   |

### New Components to Create

| Component                | Purpose                          | Location                   |
| ------------------------ | -------------------------------- | -------------------------- |
| `AISettingsTab.tsx`      | AI tab content                   | `src/components/settings/` |
| `AppSettingsTab.tsx`     | App settings tab content         | `src/components/settings/` |
| `AIModelQuickAccess.tsx` | Top-right model selector wrapper | `src/components/ai/`       |

---

## Responsive Design

| Screen Size             | Sidebar            | Settings Page       | Tab Navigation                    |
| ----------------------- | ------------------ | ------------------- | --------------------------------- |
| **Desktop (≥1024px)**   | Full (264px)       | Centered, max-w-3xl | Horizontal tabs                   |
| **Tablet (768-1023px)** | Collapsible        | Full width          | Horizontal tabs                   |
| **Mobile (<768px)**     | Hidden (hamburger) | Full screen         | Horizontal scrollable or dropdown |

**Key Points**:

- Full-page approach naturally adapts to different screen sizes
- No modal z-index issues on mobile
- Tabs work well on touch devices
- Sidebar collapse already implemented

---

## User Interaction Flows

### Flow 1: Comprehensive Configuration (Bottom-Left)

1. User clicks Settings gear in bottom-left sidebar
2. Router navigates to `/settings`
3. Page loads with AI tab active (default)
4. User configures AI provider, model, API key
5. User switches to App Settings tab
6. User adjusts theme, behavior, privacy settings
7. Changes auto-save or user clicks "Save" button

### Flow 2: Quick Model Switch (Top-Right)

1. User is working in workspace/chat
2. User clicks Brain icon in top-right (or presses `Cmd+K`)
3. ModelSelector dialog opens
4. User searches or selects new model
5. Dialog closes, new model applies immediately
6. User continues working

---

## State Management

### Stores Used

| Store                   | Purpose                                 | Scope         |
| ----------------------- | --------------------------------------- | ------------- |
| `llmStore`              | AI provider, model, API key             | Global        |
| `workspaceStore`        | Workspace-specific model override       | Per-workspace |
| New: `appSettingsStore` | Theme, behavior, notifications, privacy | Global        |

### Persistence

- **AI Settings**: Already persisted via Rust backend (Tauri commands)
- **App Settings**: Need to implement persistence (Tauri store or localStorage)
- **Privacy & Cache**: Already persisted via existing cache system

---

## Implementation Checklist

### Phase 1: Preparation

- [ ] Evaluate if `AISettings.tsx` can be reused or should be deprecated
- [ ] Create `appSettingsStore` for theme, behavior, notifications
- [ ] Define TypeScript interfaces for app settings

### Phase 2: Component Creation

- [ ] Create `AISettingsTab.tsx` component
- [ ] Create `AppSettingsTab.tsx` component
- [ ] Create `AIModelQuickAccess.tsx` wrapper

### Phase 3: Page Modifications

- [ ] Modify `src/routes/settings.tsx` to use tabbed layout
- [ ] Update `src/routes/__root.tsx` to replace Settings button with AI quick access
- [ ] Update icons: `Settings` → `Brain` or `Spark`

### Phase 4: Cleanup

- [ ] Remove `src/components/SettingsDialog.tsx`
- [ ] Remove `SettingsDialog` import and state from `__root.tsx`
- [ ] Update any remaining references to old settings modal

### Phase 5: Testing

- [ ] Test responsive behavior on desktop, tablet, mobile
- [ ] Test keyboard shortcuts (`Cmd+K`)
- [ ] Test state persistence across app restarts
- [ ] Test accessibility (keyboard navigation, screen readers)

---

## Benefits

### For Users

- **Clear purpose**: Each access point has a distinct, obvious purpose
- **Faster workflow**: Quick model switching without leaving context
- **Better mobile experience**: Full page works better on small screens
- **Reduced confusion**: No more wondering "which settings button do I use?"

### For Developers

- **Simpler architecture**: Two clear access points, no modal overlap
- **Component reuse**: Leverages existing `ProviderModelSelector` and `ModelSelector`
- **Easier maintenance**: Less code to maintain (SettingsDialog removed)
- **Better testing**: Clear separation makes testing easier

---

## Open Questions

1. **App settings persistence**: Should we use Tauri store or localStorage for theme/behavior settings?
2. **Developer settings**: Should we keep them in the UI or hide/remove them?
3. **Save behavior**: Auto-save vs explicit save button for settings changes?
4. **Default tab**: Should AI tab or App Settings tab be default when opening /settings?

---

## Future Enhancements

1. **Settings search**: Add search bar to quickly find settings
2. **Settings export/import**: Allow users to backup and restore settings
3. **Recent models**: Show recently used models in quick access dialog
4. **Settings presets**: Provide pre-configured settings profiles (e.g., "Privacy-focused", "Performance")
5. **Command palette**: Unified `Cmd+K` palette that includes settings search

---

## References

- Existing components:
  - `src/components/ai-elements/model-selector.tsx` - Command palette dialog
  - `src/components/ai-elements/provider-model-selector.tsx` - Cascading dropdowns
  - `src/routes/settings.tsx` - Current settings page
  - `src/components/SettingsDialog.tsx` - Modal to be removed

- Related documentation:
  - [PLAN.md](../../PLAN.md) - Overall implementation plan
  - [docs/](../../docs/) - Phase-by-phase implementation docs

---

**End of Design Document**
