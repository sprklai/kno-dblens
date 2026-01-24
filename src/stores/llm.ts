import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import { KeychainStorage } from "@/lib/keychain-storage";
import { DEFAULT_MODEL } from "@/lib/models";

export interface LLMProviderConfig {
  api_key: string;
  model: string;
}

interface LLMStore {
  config: LLMProviderConfig | null;
  isLoading: boolean;
  isLoadingApiKey: boolean;
  initialize: () => Promise<void>;
  loadApiKeyAsync: (provider: string) => Promise<void>;
  setConfig: (config: LLMProviderConfig) => void;
  saveApiKey: (provider: string, apiKey: string) => Promise<void>;
  getApiKey: (provider: string) => Promise<string>;
  deleteApiKey: (provider: string) => Promise<void>;
  hasApiKey: (provider: string) => Promise<boolean>;
}

const VERCEL_AI_GATEWAY_PROVIDER = "vercel-ai-gateway";

export const useLLMStore = create<LLMStore>((set, get) => ({
  config: null,
  isLoading: true,
  isLoadingApiKey: false,

  initialize: async () => {
    const startTime = performance.now();
    console.log("[LLMStore] Starting initialization...");

    // Get model from backend (SQLite) - use default if it fails
    let model = DEFAULT_MODEL;
    try {
      const modelStart = performance.now();
      model = await invoke<string>("get_llm_provider_config_command");
      console.log(
        `[LLMStore] Model from backend: ${model} (${(performance.now() - modelStart).toFixed(2)}ms)`
      );
    } catch (error) {
      console.warn(
        "[LLMStore] Failed to load model from backend, using default:",
        DEFAULT_MODEL,
        error
      );
    }

    // Initialize with empty API key - will load asynchronously later
    // This prevents blocking the splash screen for 38+ seconds on first run
    const newConfig = { api_key: "", model };
    set({ config: newConfig, isLoading: false });

    const totalDuration = (performance.now() - startTime).toFixed(2);
    console.log(
      `[LLMStore] Initialization complete (Total: ${totalDuration}ms)`
    );
  },

  loadApiKeyAsync: async (provider: string) => {
    set({ isLoadingApiKey: true });
    console.log(`[LLMStore] Loading API key for ${provider}...`);

    try {
      const keyStart = performance.now();
      const apiKey = await KeychainStorage.getApiKey(provider);
      console.log(
        `[LLMStore] API key retrieved successfully, length: ${apiKey.length} (${(performance.now() - keyStart).toFixed(2)}ms)`
      );

      const { config } = get();
      if (config && provider === VERCEL_AI_GATEWAY_PROVIDER) {
        set({ config: { ...config, api_key: apiKey }, isLoadingApiKey: false });
      }
    } catch (error) {
      console.warn(`[LLMStore] API key not found for ${provider}:`, error);
      set({ isLoadingApiKey: false });
    }
  },

  setConfig: (config) => set({ config }),

  saveApiKey: async (provider: string, apiKey: string) => {
    await KeychainStorage.setApiKey(provider, apiKey);
    // Update the config in store if it's the current provider
    const { config } = get();
    if (config && provider === VERCEL_AI_GATEWAY_PROVIDER) {
      set({ config: { ...config, api_key: apiKey } });
    }
  },

  getApiKey: async (provider: string) => {
    return await KeychainStorage.getApiKey(provider);
  },

  deleteApiKey: async (provider: string) => {
    await KeychainStorage.deleteApiKey(provider);
    // Clear the API key in store if it's the current provider
    const { config } = get();
    if (config && provider === VERCEL_AI_GATEWAY_PROVIDER) {
      set({ config: { ...config, api_key: "" } });
    }
  },

  hasApiKey: async (provider: string) => {
    try {
      await KeychainStorage.getApiKey(provider);
      return true;
    } catch {
      return false;
    }
  },
}));

// Helper to get the provider name for Vercel AI Gateway
export function getVercelProvider(): string {
  return VERCEL_AI_GATEWAY_PROVIDER;
}
