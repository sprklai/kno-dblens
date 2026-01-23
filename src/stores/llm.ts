import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

import { SecureStorage } from "@/lib/secure-storage";

export interface LLMProviderConfig {
  api_key: string;
  model: string;
}

interface LLMStore {
  config: LLMProviderConfig | null;
  isLoading: boolean;
  initialize: () => Promise<void>;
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

  initialize: async () => {
    try {
      // Get model from backend (SQLite)
      const model = await invoke<string>("get_llm_provider_config");

      // Get API key from Stronghold
      let apiKey = "";
      try {
        apiKey = await SecureStorage.getApiKey(VERCEL_AI_GATEWAY_PROVIDER);
      } catch {
        // API key not set - this is fine for new installations
      }

      set({ config: { api_key: apiKey, model }, isLoading: false });
    } catch (error) {
      console.error("Failed to load LLM config:", error);
      set({ isLoading: false });
    }
  },

  setConfig: (config) => set({ config }),

  saveApiKey: async (provider: string, apiKey: string) => {
    await SecureStorage.setApiKey(provider, apiKey);
    // Update the config in store if it's the current provider
    const { config } = get();
    if (config && provider === VERCEL_AI_GATEWAY_PROVIDER) {
      set({ config: { ...config, api_key: apiKey } });
    }
  },

  getApiKey: async (provider: string) => {
    return await SecureStorage.getApiKey(provider);
  },

  deleteApiKey: async (provider: string) => {
    await SecureStorage.deleteApiKey(provider);
    // Clear the API key in store if it's the current provider
    const { config } = get();
    if (config && provider === VERCEL_AI_GATEWAY_PROVIDER) {
      set({ config: { ...config, api_key: "" } });
    }
  },

  hasApiKey: async (provider: string) => {
    try {
      await SecureStorage.getApiKey(provider);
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
