/**
 * Test connection hook.
 *
 * This hook provides a reusable pattern for testing database connections
 * in connection dialogs, with loading state and result management.
 */

import { useCallback, useState } from "react";

import type {
  ConnectionTestResult as StoreConnectionTestResult,
  SshConfig,
} from "@/types/workspace";

import { useWorkspaceStore } from "@/stores/workspace-store";

/**
 * Result of a connection test with formatted message.
 */
export interface ConnectionTestResult {
  success: boolean;
  message: string;
  metadata?: {
    tableCount?: number;
    fileSize?: number;
  };
}

/**
 * Parameters for testing a SQLite connection.
 */
export interface SQLiteTestParams {
  databaseType: "SQLite";
  dbPath: string;
  workspaceId?: string;
}

/**
 * Parameters for testing a PostgreSQL or MySQL connection.
 */
export interface ServerTestParams {
  databaseType: "PostgreSQL" | "MySQL";
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
  useSsl?: boolean;
  sshTunnel?: SshConfig;
  workspaceId?: string;
}

/**
 * Parameters for testing a MongoDB connection.
 */
export interface MongoDBTestParams {
  databaseType: "MongoDB";
  host: string;
  port: number;
  database: string;
  username?: string;
  password?: string;
  authDatabase?: string;
  useTls?: boolean;
  sshTunnel?: SshConfig;
  workspaceId?: string;
}

/**
 * Union type for all test connection parameters.
 */
export type TestConnectionParams =
  | SQLiteTestParams
  | ServerTestParams
  | MongoDBTestParams;

/**
 * Return type for useTestConnection hook.
 */
export interface UseTestConnectionReturn {
  /** Whether a test is currently in progress */
  isTesting: boolean;
  /** The result of the last test, or null if no test has been run */
  testResult: ConnectionTestResult | null;
  /** Run a connection test with the given parameters */
  testConnection: (
    params: TestConnectionParams
  ) => Promise<ConnectionTestResult>;
  /** Reset the test result to null */
  resetTestResult: () => void;
  /** Clear both the result and any error state */
  clearState: () => void;
}

/**
 * Hook for testing database connections.
 *
 * @example
 * ```tsx
 * function ConnectionDialog() {
 *   const { isTesting, testResult, testConnection, resetTestResult } = useTestConnection();
 *
 *   const handleTest = async () => {
 *     await testConnection({
 *       databaseType: "SQLite",
 *       dbPath: "/path/to/database.db",
 *     });
 *   };
 *
 *   return (
 *     <div>
 *       {testResult && (
 *         <Alert variant={testResult.success ? "success" : "error"}>
 *           {testResult.message}
 *         </Alert>
 *       )}
 *       <Button onClick={handleTest} disabled={isTesting}>
 *         {isTesting ? "Testing..." : "Test Connection"}
 *       </Button>
 *     </div>
 *   );
 * }
 * ```
 */
export function useTestConnection(): UseTestConnectionReturn {
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(
    null
  );

  const storeTestConnection = useWorkspaceStore(
    (state) => state.testConnection
  );

  const testConnection = useCallback(
    async (params: TestConnectionParams): Promise<ConnectionTestResult> => {
      setIsTesting(true);
      setTestResult(null);

      try {
        // Cast to the store's expected type - they're compatible
        const result = await storeTestConnection(
          params as Parameters<typeof storeTestConnection>[0]
        );

        const connectionResult: ConnectionTestResult = {
          success: result.success,
          message: result.success
            ? formatSuccessMessage(result)
            : result.error || "Connection failed",
          metadata: result.metadata
            ? {
                tableCount: result.metadata.table_count,
                fileSize: result.metadata.file_size,
              }
            : undefined,
        };

        setTestResult(connectionResult);
        return connectionResult;
      } catch (error) {
        const errorResult: ConnectionTestResult = {
          success: false,
          message: error instanceof Error ? error.message : "Connection failed",
        };
        setTestResult(errorResult);
        return errorResult;
      } finally {
        setIsTesting(false);
      }
    },
    [storeTestConnection]
  );

  const resetTestResult = useCallback(() => {
    setTestResult(null);
  }, []);

  const clearState = useCallback(() => {
    setIsTesting(false);
    setTestResult(null);
  }, []);

  return {
    isTesting,
    testResult,
    testConnection,
    resetTestResult,
    clearState,
  };
}

/**
 * Format a success message from the connection test result.
 */
function formatSuccessMessage(result: StoreConnectionTestResult): string {
  const parts: string[] = ["Connection successful!"];

  if (result.metadata) {
    const details: string[] = [];

    if (result.metadata.table_count !== undefined) {
      details.push(`${result.metadata.table_count} tables`);
    }

    if (result.metadata.file_size !== undefined) {
      const sizeKb = (result.metadata.file_size / 1024).toFixed(2);
      details.push(`${sizeKb} KB`);
    }

    if (details.length > 0) {
      parts.push(`Found ${details.join(", ")}`);
    }
  }

  return parts.join(" ");
}
