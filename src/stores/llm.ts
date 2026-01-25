import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import { KeychainStorage } from "@/lib/keychain-storage";
import {
  DEFAULT_MODEL,
  DEFAULT_PROVIDER,
  type ProviderWithModels,
} from "@/lib/models";

/**
 * LLM provider configuration stored in the frontend.
 * Matches backend LLMProviderConfigResponse which uses camelCase.
 * API keys are stored in the OS keychain, not in this config.
 */
export interface LLMProviderConfig {
  providerId: string;
  modelId: string;
  apiKey: string;
  // Backward compatibility: alias for modelId
  model: string;
}

/**
 * Helper to create LLMProviderConfig with backward compatibility.
 * Note: Backend uses camelCase for serialization.
 */
function createConfig(
  providerId: string,
  modelId: string,
  apiKey: string
): LLMProviderConfig {
  return {
    providerId,
    modelId,
    apiKey,
    model: modelId, // Alias for backward compatibility
  };
}

interface LLMStore {
  // Current provider + model configuration
  config: LLMProviderConfig | null;

  // List of providers with their models (loaded from backend)
  providersWithModels: ProviderWithModels[];

  // Loading states
  isLoading: boolean;
  isLoadingApiKey: boolean;
  isLoadingProviders: boolean;

  // Initialize the store (load config from backend)
  initialize: () => Promise<void>;

  // Load providers and models from backend
  loadProvidersAndModels: () => Promise<void>;

  // Load API key asynchronously (non-blocking)
  loadApiKeyAsync: () => Promise<void>;

  // Legacy: Load API key asynchronously for a specific provider
  loadApiKeyAsyncForProvider: (provider: string) => Promise<void>;

  // Update configuration (accepts partial config for backward compatibility)
  setConfig: (config: Partial<LLMProviderConfig>) => void;

  // Save API key to keychain for current provider
  saveApiKey: (apiKey: string) => Promise<void>;

  // Legacy: Save API key to keychain for a specific provider
  saveApiKeyForProvider: (provider: string, apiKey: string) => Promise<void>;

  // Get API key for a specific provider
  getApiKey: (providerId: string) => Promise<string>;

  // Delete API key for current provider
  deleteApiKey: () => Promise<void>;

  // Check if provider has API key
  hasApiKey: (providerId: string) => Promise<boolean>;

  // Add a custom model
  addCustomModel: (
    providerId: string,
    modelId: string,
    displayName: string
  ) => Promise<void>;

  // Delete a custom model
  deleteModel: (modelId: string) => Promise<void>;

  // Save provider + model configuration to backend
  saveProviderConfig: (providerId: string, modelId: string) => Promise<void>;
}

export const useLLMStore = create<LLMStore>((set, get) => ({
  config: null,
  providersWithModels: [],
  isLoading: true,
  isLoadingApiKey: false,
  isLoadingProviders: false,

  initialize: async () => {
    const startTime = performance.now();
    console.log("[LLMStore] Starting initialization...");

    try {
      // Get provider and model from backend (SQLite)
      const configResponse = await invoke<{
        providerId: string;
        modelId: string;
      }>("get_llm_provider_config_command");

      console.log(
        `[LLMStore] Config from backend: ${configResponse.providerId}/${configResponse.modelId}`
      );

      // Initialize with empty API key - will load asynchronously later
      // This prevents blocking the splash screen on first run
      const newConfig = createConfig(
        configResponse.providerId,
        configResponse.modelId,
        ""
      );
      set({ config: newConfig, isLoading: false });

      const totalDuration = (performance.now() - startTime).toFixed(2);
      console.log(
        `[LLMStore] Initialization complete (Total: ${totalDuration}ms)`
      );
    } catch (error) {
      console.warn(
        "[LLMStore] Failed to load config from backend, using defaults:",
        error
      );
      // Fall back to defaults
      const newConfig = createConfig(DEFAULT_PROVIDER, DEFAULT_MODEL, "");
      set({ config: newConfig, isLoading: false });
    }
  },

  loadProvidersAndModels: async () => {
    set({ isLoadingProviders: true });
    console.log("[LLMStore] Loading providers and models...");

    try {
      const providers = await invoke<ProviderWithModels[]>(
        "list_providers_and_models_command"
      );
      console.log(
        `[LLMStore] Loaded ${providers.length} providers with ${providers.reduce(
          (sum, p) => sum + p.models.length,
          0
        )} total models`
      );
      set({ providersWithModels: providers, isLoadingProviders: false });
    } catch (error) {
      console.error("[LLMStore] Failed to load providers and models:", error);
      set({ isLoadingProviders: false });
    }
  },

  loadApiKeyAsync: async () => {
    const { config } = get();
    if (!config) {
      console.debug("[LLMStore] No config, skipping API key load");
      return;
    }

    set({ isLoadingApiKey: true });
    console.log(`[LLMStore] Loading API key for ${config.providerId}...`);

    try {
      const keyStart = performance.now();
      const apiKey = await KeychainStorage.getApiKey(config.providerId);
      console.log(
        `[LLMStore] API key retrieved successfully, length: ${apiKey.length} (${(performance.now() - keyStart).toFixed(2)}ms)`
      );

      set({ config: { ...config, apiKey: apiKey }, isLoadingApiKey: false });
    } catch (error) {
      // This is expected on first run when no API key has been saved yet
      console.debug(
        `[LLMStore] No API key saved yet for ${config.providerId} (expected on first run)`
      );
      set({ isLoadingApiKey: false });
    }
  },

  setConfig: (config) => {
    const current = get().config;
    if (current) {
      // Merge with existing config, use `model` to set `modelId` if not provided
      const merged = createConfig(
        config.providerId || current.providerId,
        config.modelId || config.model || current.modelId,
        config.apiKey ?? current.apiKey
      );
      set({ config: merged });
    } else {
      // Create new config from partial, use defaults for missing fields
      const newConfig = createConfig(
        config.providerId || DEFAULT_PROVIDER,
        config.modelId || config.model || DEFAULT_MODEL,
        config.apiKey || ""
      );
      set({ config: newConfig });
    }
  },

  saveApiKey: async (apiKey: string) => {
    const { config } = get();
    if (!config) {
      throw new Error("No configuration set");
    }

    await KeychainStorage.setApiKey(config.providerId, apiKey);
    set({ config: { ...config, apiKey: apiKey } });
    console.log(`[LLMStore] API key saved for ${config.providerId}`);
  },

  getApiKey: async (providerId: string) => {
    return await KeychainStorage.getApiKey(providerId);
  },

  deleteApiKey: async () => {
    const { config } = get();
    if (!config) {
      throw new Error("No configuration set");
    }

    await KeychainStorage.deleteApiKey(config.providerId);
    set({ config: { ...config, apiKey: "" } });
    console.log(`[LLMStore] API key deleted for ${config.providerId}`);
  },

  hasApiKey: async (providerId: string) => {
    try {
      await KeychainStorage.getApiKey(providerId);
      return true;
    } catch {
      return false;
    }
  },

  addCustomModel: async (
    providerId: string,
    modelId: string,
    displayName: string
  ) => {
    console.log(
      `[LLMStore] Adding custom model: ${providerId}/${modelId} (${displayName})`
    );

    await invoke("add_custom_model_command", {
      providerId,
      modelId,
      displayName,
    });

    // Reload providers and models to get the updated list
    await get().loadProvidersAndModels();
  },

  deleteModel: async (modelId: string) => {
    console.log(`[LLMStore] Deleting model: ${modelId}`);

    await invoke("delete_model_command", { modelId });

    // Reload providers and models to get the updated list
    await get().loadProvidersAndModels();
  },

  saveProviderConfig: async (providerId: string, modelId: string) => {
    console.log(`[LLMStore] Saving provider config: ${providerId}/${modelId}`);

    await invoke("configure_llm_provider_command", {
      providerId,
      modelId,
    });

    // Update local config
    const { config } = get();
    if (config) {
      set({
        config: {
          ...config,
          providerId: providerId,
          modelId: modelId,
          // Keep existing API key if provider hasn't changed, otherwise clear it
          apiKey: config.providerId === providerId ? config.apiKey : "",
          model: modelId, // Update alias as well
        },
      });
    }
  },

  // Backward compatibility: Load API key for a specific provider
  loadApiKeyAsyncForProvider: async (provider: string) => {
    set({ isLoadingApiKey: true });
    console.log(`[LLMStore] Loading API key for ${provider}... (legacy)`);

    try {
      const keyStart = performance.now();
      const apiKey = await KeychainStorage.getApiKey(provider);
      console.log(
        `[LLMStore] API key retrieved successfully, length: ${apiKey.length} (${(performance.now() - keyStart).toFixed(2)}ms)`
      );

      const { config } = get();
      if (config && config.providerId === provider) {
        set({
          config: { ...config, apiKey: apiKey, model: config.modelId },
          isLoadingApiKey: false,
        });
      } else {
        set({ isLoadingApiKey: false });
      }
    } catch (error) {
      console.warn(`[LLMStore] API key not found for ${provider}:`, error);
      set({ isLoadingApiKey: false });
    }
  },

  // Backward compatibility: Save API key for a specific provider
  saveApiKeyForProvider: async (provider: string, apiKey: string) => {
    await KeychainStorage.setApiKey(provider, apiKey);
    const { config } = get();
    if (config && config.providerId === provider) {
      set({ config: { ...config, apiKey: apiKey, model: config.modelId } });
    }
    console.log(`[LLMStore] API key saved for ${provider} (legacy)`);
  },
}));

// Helper to get the default provider ID
export function getDefaultProvider(): string {
  return DEFAULT_PROVIDER;
}

// Helper to get the default model ID
export function getDefaultModel(): string {
  return DEFAULT_MODEL;
}

// Backward compatibility: Legacy helper for Vercel AI Gateway
export function getVercelProvider(): string {
  return "vercel-ai-gateway";
}

// Backward compatibility: Wrapper functions for legacy API
export async function saveApiKey(
  provider: string,
  apiKey: string
): Promise<void> {
  return useLLMStore.getState().saveApiKeyForProvider(provider, apiKey);
}

export async function loadApiKeyAsync(provider: string): Promise<void> {
  return useLLMStore.getState().loadApiKeyAsyncForProvider(provider);
}
