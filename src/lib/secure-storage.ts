import { appDataDir } from "@tauri-apps/api/path";
import { Client, Stronghold } from "@tauri-apps/plugin-stronghold";

import type {
  SecretResponse,
  SecretCategoryType,
} from "../types/secure-storage";

let strongholdInstance: Stronghold | null = null;
let clientInstance: Client | null = null;
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingSave = false;

async function initStronghold(): Promise<{
  stronghold: Stronghold;
  client: Client;
}> {
  if (strongholdInstance && clientInstance) {
    return { stronghold: strongholdInstance, client: clientInstance };
  }

  const vaultPath = `${await appDataDir()}/secrets.hold`;
  const vaultPassword = "dblens-secure-vault";

  strongholdInstance = await Stronghold.load(vaultPath, vaultPassword);

  const clientName = "dblens-secrets";
  try {
    clientInstance = await strongholdInstance.loadClient(clientName);
  } catch {
    clientInstance = await strongholdInstance.createClient(clientName);
  }

  return { stronghold: strongholdInstance, client: clientInstance };
}

async function insertRecord(
  store: any,
  key: string,
  value: string
): Promise<void> {
  const data = Array.from(new TextEncoder().encode(value));
  await store.insert(key, data);
}

async function getRecord(store: any, key: string): Promise<string> {
  const data = await store.get(key);
  if (!data) {
    throw new Error(`Key not found: ${key}`);
  }
  return new TextDecoder().decode(new Uint8Array(data));
}

function buildKey(category: string, key: string): string {
  return `${category}:${key}`;
}

// Debounced save to avoid multiple rapid disk writes
function scheduleSave(stronghold: Stronghold): void {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }
  pendingSave = true;
  saveTimeout = setTimeout(async () => {
    try {
      await stronghold.save();
    } catch (error) {
      console.error("Failed to save Stronghold vault:", error);
    }
    pendingSave = false;
  }, 100); // Save after 100ms of inactivity
}

// Force save any pending changes before app closes
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", async () => {
    if (pendingSave && strongholdInstance) {
      await strongholdInstance.save();
    }
  });
}

export class SecureStorage {
  static async setSecret(
    key: string,
    value: string,
    category: SecretCategoryType,
    metadata?: Record<string, string>
  ): Promise<void> {
    const { stronghold, client } = await initStronghold();
    const store = client.getStore();

    const entry: SecretResponse = {
      key,
      value,
      category,
      metadata,
    };

    const fullKey = buildKey(category, key);
    await insertRecord(store, fullKey, JSON.stringify(entry));
    await this.addKeyToMetadata(store, category, key);

    // Optimized: use debounced save instead of immediate
    scheduleSave(stronghold);
  }

  static async getSecret(
    key: string,
    category: SecretCategoryType
  ): Promise<SecretResponse> {
    const { client } = await initStronghold();
    const store = client.getStore();

    const fullKey = buildKey(category, key);
    const data = await getRecord(store, fullKey);
    return JSON.parse(data) as SecretResponse;
  }

  static async updateSecret(
    key: string,
    value: string,
    category: SecretCategoryType,
    metadata?: Record<string, string>
  ): Promise<void> {
    await this.setSecret(key, value, category, metadata);
  }

  static async deleteSecret(
    key: string,
    category: SecretCategoryType
  ): Promise<void> {
    const { stronghold, client } = await initStronghold();
    const store = client.getStore();

    const fullKey = buildKey(category, key);
    await store.remove(fullKey);
    await this.removeKeyFromMetadata(store, category, key);
    await stronghold.save();
  }

  static async listKeys(category: SecretCategoryType): Promise<string[]> {
    const { client } = await initStronghold();
    const store = client.getStore();

    const metadataKey = `__metadata__:${category}`;

    try {
      const data = await store.get(metadataKey);
      if (!data) {
        return [];
      }
      const metadataStr = new TextDecoder().decode(new Uint8Array(data));
      const metadata = JSON.parse(metadataStr);
      return metadata.keys || [];
    } catch {
      return [];
    }
  }

  private static async addKeyToMetadata(
    store: any,
    category: string,
    key: string
  ): Promise<void> {
    const metadataKey = `__metadata__:${category}`;
    let keys: string[] = [];

    try {
      const data = await store.get(metadataKey);
      if (data) {
        const metadataStr = new TextDecoder().decode(new Uint8Array(data));
        const metadata = JSON.parse(metadataStr);
        keys = metadata.keys || [];
      }
    } catch {
      keys = [];
    }

    if (!keys.includes(key)) {
      keys.push(key);
      const metadata = { keys };
      const metadataData = Array.from(
        new TextEncoder().encode(JSON.stringify(metadata))
      );
      await store.insert(metadataKey, metadataData);
    }
  }

  private static async removeKeyFromMetadata(
    store: any,
    category: string,
    key: string
  ): Promise<void> {
    const metadataKey = `__metadata__:${category}`;

    try {
      const data = await store.get(metadataKey);
      if (data) {
        const metadataStr = new TextDecoder().decode(new Uint8Array(data));
        const metadata = JSON.parse(metadataStr);
        const keys = (metadata.keys || []).filter((k: string) => k !== key);
        const newMetadata = { keys };
        const metadataData = Array.from(
          new TextEncoder().encode(JSON.stringify(newMetadata))
        );
        await store.insert(metadataKey, metadataData);
      }
    } catch {
      // Ignore errors
    }
  }

  static async hasSecret(
    key: string,
    category: SecretCategoryType
  ): Promise<boolean> {
    try {
      await this.getSecret(key, category);
      return true;
    } catch {
      return false;
    }
  }

  static async setApiKey(provider: string, apiKey: string): Promise<void> {
    await this.setSecret(provider, apiKey, "api_key", { provider });
  }

  static async getApiKey(provider: string): Promise<string> {
    const secret = await this.getSecret(provider, "api_key");
    return secret.value;
  }

  static async deleteApiKey(provider: string): Promise<void> {
    await this.deleteSecret(provider, "api_key");
  }

  static async listApiKeyProviders(): Promise<string[]> {
    return await this.listKeys("api_key");
  }
}

export const apiKeyHelpers = {
  async setOpenAIKey(apiKey: string): Promise<void> {
    await SecureStorage.setApiKey("openai", apiKey);
  },

  async getOpenAIKey(): Promise<string | null> {
    try {
      return await SecureStorage.getApiKey("openai");
    } catch {
      return null;
    }
  },

  async setAnthropicKey(apiKey: string): Promise<void> {
    await SecureStorage.setApiKey("anthropic", apiKey);
  },

  async getAnthropicKey(): Promise<string | null> {
    try {
      return await SecureStorage.getApiKey("anthropic");
    } catch {
      return null;
    }
  },

  async setGeminiKey(apiKey: string): Promise<void> {
    await SecureStorage.setApiKey("gemini", apiKey);
  },

  async getGeminiKey(): Promise<string | null> {
    try {
      return await SecureStorage.getApiKey("gemini");
    } catch {
      return null;
    }
  },

  async setGroqKey(apiKey: string): Promise<void> {
    await SecureStorage.setApiKey("groq", apiKey);
  },

  async getGroqKey(): Promise<string | null> {
    try {
      return await SecureStorage.getApiKey("groq");
    } catch {
      return null;
    }
  },

  async setOllamaKey(apiKey: string): Promise<void> {
    await SecureStorage.setApiKey("ollama", apiKey);
  },

  async getOllamaKey(): Promise<string | null> {
    try {
      return await SecureStorage.getApiKey("ollama");
    } catch {
      return null;
    }
  },

  async deleteProvider(provider: string): Promise<void> {
    await SecureStorage.deleteApiKey(provider);
  },

  async hasProvider(provider: string): Promise<boolean> {
    try {
      await SecureStorage.getApiKey(provider);
      return true;
    } catch {
      return false;
    }
  },

  async getAllProviders(): Promise<string[]> {
    return await SecureStorage.listApiKeyProviders();
  },
};
