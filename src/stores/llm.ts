import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

export interface LLMProviderConfig {
  api_key: string;
  model: string;
}

interface LLMStore {
  config: LLMProviderConfig | null;
  isLoading: boolean;
  initialize: () => Promise<void>;
  setConfig: (config: LLMProviderConfig) => void;
}

export const useLLMStore = create<LLMStore>((set) => ({
  config: null,
  isLoading: true,

  initialize: async () => {
    try {
      const config = await invoke<LLMProviderConfig>("get_llm_provider_config");
      set({ config, isLoading: false });
    } catch (error) {
      console.error("Failed to load LLM config:", error);
      set({ isLoading: false });
    }
  },

  setConfig: (config) => set({ config }),
}));
