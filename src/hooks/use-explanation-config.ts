import { useCallback } from "react";

import { KeychainStorage } from "@/lib/keychain-storage";
import { getVerbosity } from "@/lib/settings";
import { getVercelProvider } from "@/stores/llm";
import { useWorkspaceStore } from "@/stores/workspace-store";

/**
 * Hook to fetch AI explanation configuration for a workspace.
 *
 * Returns a memoized callback that fetches:
 * - API key from the OS keychain
 * - Model configuration for the workspace
 * - Current verbosity setting from app settings
 *
 * @param workspaceId - The workspace ID to get configuration for
 * @returns A callback function that returns the explanation configuration
 */
export function useExplanationConfig(workspaceId: string) {
  const getWorkspaceModel = useWorkspaceStore(
    (state) => state.getWorkspaceModel
  );

  return useCallback(async () => {
    const apiKey = await KeychainStorage.getApiKey(getVercelProvider());
    const model = getWorkspaceModel(workspaceId);
    const verbosity = await getVerbosity();
    return { apiKey, model, verbosity };
  }, [workspaceId, getWorkspaceModel]);
}
