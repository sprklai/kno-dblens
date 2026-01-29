/**
 * React hooks for cache management across the application.
 *
 * These hooks provide convenient interfaces to the cache service for
 * different data types: overview, schema, ERD, chat, insights, and metadata.
 *
 * All hooks are workspace-scoped and database-agnostic, working seamlessly
 * with SQLite, PostgreSQL, and MySQL.
 */

import { useCallback, useEffect, useState } from "react";

import { cacheService, type DatabaseType } from "@/lib/cache-service";
import { useWorkspaceStore } from "@/stores/workspace-store";

/**
 * Hook to cache and retrieve database overview data
 *
 * Overview includes table counts, relationship counts, and database statistics
 */
export function useOverviewCache() {
  const { activeWorkspaceId } = useWorkspaceStore();
  const [isOffline, setIsOffline] = useState(false);

  const getOverview = useCallback(async () => {
    if (!activeWorkspaceId) return null;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "overview",
    });

    const cached = await cacheService.get<{
      tableCount: number;
      relationshipCount: number;
      databaseType: DatabaseType;
      lastAnalyzed: number;
    }>(key);

    if (cached) {
      setIsOffline(true);
    }

    return cached;
  }, [activeWorkspaceId]);

  const setOverview = useCallback(
    async (
      data: {
        tableCount: number;
        relationshipCount: number;
        databaseType: DatabaseType;
        lastAnalyzed: number;
      },
      databaseType: DatabaseType
    ) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "overview",
      });

      await cacheService.set(key, data, {
        workspaceId: activeWorkspaceId,
        databaseType,
        cacheType: "OVERVIEW",
      });

      setIsOffline(false);
    },
    [activeWorkspaceId]
  );

  const invalidateOverview = useCallback(async () => {
    if (!activeWorkspaceId) return;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "overview",
    });

    await cacheService.invalidate(key);
  }, [activeWorkspaceId]);

  return {
    getOverview,
    setOverview,
    invalidateOverview,
    isOffline,
  };
}

/**
 * Hook to cache and retrieve schema metadata
 *
 * Enhances the existing schema caching with more control and metadata
 */
export function useSchemaCache() {
  const { activeWorkspaceId } = useWorkspaceStore();
  const [isOffline, setIsOffline] = useState(false);

  const getSchema = useCallback(async () => {
    if (!activeWorkspaceId) return null;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "schema",
    });

    const cached = await cacheService.get<any>(key);

    if (cached) {
      setIsOffline(true);
    }

    return cached;
  }, [activeWorkspaceId]);

  const setSchema = useCallback(
    async (schema: any, databaseType: DatabaseType, fingerprint: string) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "schema",
      });

      await cacheService.set(key, schema, {
        workspaceId: activeWorkspaceId,
        databaseType,
        cacheType: "SCHEMA",
        fingerprint,
      });

      setIsOffline(false);
    },
    [activeWorkspaceId]
  );

  const invalidateSchema = useCallback(async () => {
    if (!activeWorkspaceId) return;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "schema",
    });

    await cacheService.invalidate(key);
  }, [activeWorkspaceId]);

  const markSchemaStale = useCallback(async () => {
    if (!activeWorkspaceId) return;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "schema",
    });

    await cacheService.markStale(key);
  }, [activeWorkspaceId]);

  const isSchemaStale = useCallback(async () => {
    if (!activeWorkspaceId) return true;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "schema",
    });

    return cacheService.isStale(key);
  }, [activeWorkspaceId]);

  return {
    getSchema,
    setSchema,
    invalidateSchema,
    markSchemaStale,
    isSchemaStale,
    isOffline,
  };
}

/**
 * Hook to cache and retrieve ERD relationship data
 *
 * Caches relationship graphs for offline visualization
 */
export function useERDCache() {
  const { activeWorkspaceId } = useWorkspaceStore();
  const [isOffline, setIsOffline] = useState(false);

  const getRelationships = useCallback(async () => {
    if (!activeWorkspaceId) return null;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "erd",
      entityType: "relationships",
    });

    const cached = await cacheService.get<any[]>(key);

    if (cached) {
      setIsOffline(true);
    }

    return cached;
  }, [activeWorkspaceId]);

  const setRelationships = useCallback(
    async (relationships: any[], databaseType: DatabaseType) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "erd",
        entityType: "relationships",
      });

      // Generate fingerprint from relationship data
      const fingerprint = JSON.stringify(relationships);

      await cacheService.set(key, relationships, {
        workspaceId: activeWorkspaceId,
        databaseType,
        cacheType: "ERD",
        fingerprint,
      });

      setIsOffline(false);
    },
    [activeWorkspaceId]
  );

  const invalidateERD = useCallback(async () => {
    if (!activeWorkspaceId) return;

    await cacheService.invalidateByType(activeWorkspaceId, "ERD");
  }, [activeWorkspaceId]);

  const hasERDChanged = useCallback(
    async (newRelationships: any[]) => {
      if (!activeWorkspaceId) return true;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "erd",
        entityType: "relationships",
      });

      const newFingerprint = JSON.stringify(newRelationships);
      return cacheService.hasFingerprintChanged(key, newFingerprint);
    },
    [activeWorkspaceId]
  );

  return {
    getRelationships,
    setRelationships,
    invalidateERD,
    hasERDChanged,
    isOffline,
  };
}

/**
 * Hook to cache and retrieve chat sessions and messages
 *
 * Caches chat history for offline access
 */
export function useChatCache() {
  const { activeWorkspaceId } = useWorkspaceStore();
  const [isOffline, setIsOffline] = useState(false);

  const getSessions = useCallback(async () => {
    if (!activeWorkspaceId) return null;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "chat",
      entityType: "sessions",
    });

    const cached = await cacheService.get<any[]>(key);

    if (cached) {
      setIsOffline(true);
    }

    return cached;
  }, [activeWorkspaceId]);

  const setSessions = useCallback(
    async (sessions: any[], databaseType: DatabaseType) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "chat",
        entityType: "sessions",
      });

      await cacheService.set(key, sessions, {
        workspaceId: activeWorkspaceId,
        databaseType,
        cacheType: "CHAT",
      });

      setIsOffline(false);
    },
    [activeWorkspaceId]
  );

  const getSession = useCallback(
    async (sessionId: string) => {
      if (!activeWorkspaceId) return null;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "chat",
        entityType: "session",
        entityId: sessionId,
      });

      const cached = await cacheService.get<any>(key);

      if (cached) {
        setIsOffline(true);
      }

      return cached;
    },
    [activeWorkspaceId]
  );

  const setSession = useCallback(
    async (sessionId: string, session: any, databaseType: DatabaseType) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "chat",
        entityType: "session",
        entityId: sessionId,
      });

      await cacheService.set(key, session, {
        workspaceId: activeWorkspaceId,
        databaseType,
        cacheType: "CHAT",
      });

      setIsOffline(false);
    },
    [activeWorkspaceId]
  );

  const invalidateChat = useCallback(async () => {
    if (!activeWorkspaceId) return;

    await cacheService.invalidateByType(activeWorkspaceId, "CHAT");
  }, [activeWorkspaceId]);

  const invalidateSession = useCallback(
    async (sessionId: string) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "chat",
        entityType: "session",
        entityId: sessionId,
      });

      await cacheService.invalidate(key);
    },
    [activeWorkspaceId]
  );

  return {
    getSessions,
    setSessions,
    getSession,
    setSession,
    invalidateChat,
    invalidateSession,
    isOffline,
  };
}

/**
 * Hook to cache and retrieve insights data
 *
 * Caches AI-generated insights for offline viewing
 */
export function useInsightsCache() {
  const { activeWorkspaceId } = useWorkspaceStore();
  const [isOffline, setIsOffline] = useState(false);

  const getInsights = useCallback(async () => {
    if (!activeWorkspaceId) return null;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "insights",
    });

    const cached = await cacheService.get<
      Array<{
        type: string;
        title: string;
        description: string;
        confidence: number;
      }>
    >(key);

    if (cached) {
      setIsOffline(true);
    }

    return cached;
  }, [activeWorkspaceId]);

  const setInsights = useCallback(
    async (
      insights: Array<{
        type: string;
        title: string;
        description: string;
        confidence: number;
      }>,
      databaseType: DatabaseType
    ) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "insights",
      });

      await cacheService.set(key, insights, {
        workspaceId: activeWorkspaceId,
        databaseType,
        cacheType: "INSIGHTS",
      });

      setIsOffline(false);
    },
    [activeWorkspaceId]
  );

  const invalidateInsights = useCallback(async () => {
    if (!activeWorkspaceId) return;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "insights",
    });

    await cacheService.invalidate(key);
  }, [activeWorkspaceId]);

  return {
    getInsights,
    setInsights,
    invalidateInsights,
    isOffline,
  };
}

/**
 * Hook to cache and retrieve table/column metadata
 *
 * Caches detailed table and column information for offline browsing
 */
export function useMetadataCache() {
  const { activeWorkspaceId } = useWorkspaceStore();
  const [isOffline, setIsOffline] = useState(false);

  const getTableMetadata = useCallback(
    async (tableName: string) => {
      if (!activeWorkspaceId) return null;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "metadata",
        entityType: "table",
        entityId: tableName,
      });

      const cached = await cacheService.get<any>(key);

      if (cached) {
        setIsOffline(true);
      }

      return cached;
    },
    [activeWorkspaceId]
  );

  const setTableMetadata = useCallback(
    async (tableName: string, metadata: any, databaseType: DatabaseType) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "metadata",
        entityType: "table",
        entityId: tableName,
      });

      await cacheService.set(key, metadata, {
        workspaceId: activeWorkspaceId,
        databaseType,
        cacheType: "METADATA",
      });

      setIsOffline(false);
    },
    [activeWorkspaceId]
  );

  const getColumnMetadata = useCallback(
    async (tableName: string, columnName: string) => {
      if (!activeWorkspaceId) return null;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "metadata",
        entityType: "column",
        entityId: `${tableName}.${columnName}`,
      });

      const cached = await cacheService.get<any>(key);

      if (cached) {
        setIsOffline(true);
      }

      return cached;
    },
    [activeWorkspaceId]
  );

  const setColumnMetadata = useCallback(
    async (
      tableName: string,
      columnName: string,
      metadata: any,
      databaseType: DatabaseType
    ) => {
      if (!activeWorkspaceId) return;

      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "metadata",
        entityType: "column",
        entityId: `${tableName}.${columnName}`,
      });

      await cacheService.set(key, metadata, {
        workspaceId: activeWorkspaceId,
        databaseType,
        cacheType: "METADATA",
      });

      setIsOffline(false);
    },
    [activeWorkspaceId]
  );

  const invalidateMetadata = useCallback(async () => {
    if (!activeWorkspaceId) return;

    await cacheService.invalidateByType(activeWorkspaceId, "METADATA");
  }, [activeWorkspaceId]);

  return {
    getTableMetadata,
    setTableMetadata,
    getColumnMetadata,
    setColumnMetadata,
    invalidateMetadata,
    isOffline,
  };
}

/**
 * Hook to detect online/offline status
 *
 * Monitors connection status and provides real-time updates
 */
export function useOnlineStatus() {
  const { connectionStatus } = useWorkspaceStore();
  const [isOnline, setIsOnline] = useState(true);
  const [isOnlineForBackend, setIsOnlineForBackend] = useState(true);

  useEffect(() => {
    // Check browser online status
    setIsOnline(navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    // Check if connected to database backend
    setIsOnlineForBackend(connectionStatus === "connected");
  }, [connectionStatus]);

  return {
    isOnline: isOnline && isOnlineForBackend,
    isBrowserOnline: isOnline,
    isBackendOnline: isOnlineForBackend,
    connectionStatus,
  };
}

/**
 * Get current online status without using hook (for store usage)
 *
 * This is a non-reactive version for use in store actions
 */
export function getOnlineStatus(): {
  isOnline: boolean;
  isBrowserOnline: boolean;
  isBackendOnline: boolean;
  connectionStatus: "connected" | "disconnected" | "connecting";
} {
  const workspaceState = useWorkspaceStore.getState();
  return {
    isOnline:
      navigator.onLine && workspaceState.connectionStatus === "connected",
    isBrowserOnline: navigator.onLine,
    isBackendOnline: workspaceState.connectionStatus === "connected",
    connectionStatus: workspaceState.connectionStatus,
  };
}

/**
 * Hook to manage update queue for offline changes
 *
 * When offline, changes are queued and synced when connection returns
 */
export function useOfflineQueue() {
  const { activeWorkspaceId } = useWorkspaceStore();
  const [queue, setQueue] = useState<
    Array<{ id: string; action: string; data: any }>
  >([]);

  const enqueue = useCallback(
    async (action: string, data: any) => {
      const id = crypto.randomUUID();
      const item = { id, action, data };

      setQueue((prev) => [...prev, item]);

      // Persist to cache
      if (activeWorkspaceId) {
        const key = cacheService.generateKey({
          workspaceId: activeWorkspaceId,
          cacheType: "queue",
        });

        const currentQueue = await cacheService.get<typeof queue>(key);
        const updatedQueue = [...(currentQueue?.data || []), item];

        await cacheService.set(key, updatedQueue, {
          workspaceId: activeWorkspaceId,
          databaseType: "sqlite", // Queue doesn't depend on DB type
          cacheType: "CHAT", // Use longest TTL
        });
      }
    },
    [activeWorkspaceId]
  );

  const dequeue = useCallback(async () => {
    if (queue.length === 0) return null;

    const [item, ...rest] = queue;
    setQueue(rest);

    // Persist updated queue
    if (activeWorkspaceId) {
      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "queue",
      });

      if (rest.length === 0) {
        await cacheService.invalidate(key);
      } else {
        await cacheService.set(key, rest, {
          workspaceId: activeWorkspaceId,
          databaseType: "sqlite",
          cacheType: "CHAT",
        });
      }
    }

    return item;
  }, [activeWorkspaceId, queue]);

  const loadQueue = useCallback(async () => {
    if (!activeWorkspaceId) return;

    const key = cacheService.generateKey({
      workspaceId: activeWorkspaceId,
      cacheType: "queue",
    });

    const cached = await cacheService.get<typeof queue>(key);
    if (cached) {
      setQueue(cached.data);
    }
  }, [activeWorkspaceId]);

  const clearQueue = useCallback(async () => {
    setQueue([]);

    if (activeWorkspaceId) {
      const key = cacheService.generateKey({
        workspaceId: activeWorkspaceId,
        cacheType: "queue",
      });

      await cacheService.invalidate(key);
    }
  }, [activeWorkspaceId]);

  return {
    queue,
    enqueue,
    dequeue,
    loadQueue,
    clearQueue,
    hasPendingItems: queue.length > 0,
  };
}
