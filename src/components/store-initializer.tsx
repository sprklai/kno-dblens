import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";

import { isTauri } from "@/lib/platform";
import { useLLMStore } from "@/stores/llm";
import { useSettings } from "@/stores/settings";
import { useTheme } from "@/stores/theme";
import { initializeTitleUpdateListener } from "@/stores/chat-store";

interface StoreInitializerProps {
  children: React.ReactNode;
}

export function StoreInitializer({ children }: StoreInitializerProps) {
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const initializeSettings = useSettings((state) => state.initialize);
  const initializeTheme = useTheme((state) => state.initialize);
  const initializeLLM = useLLMStore((state) => state.initialize);
  const loadAllApiKeys = useLLMStore((state) => state.loadAllApiKeys);

  // Prevent double initialization in React StrictMode
  const hasInitialized = useRef(false);

  // Check if running in browser (not Tauri)
  if (!isTauri()) {
    return <NativeOnlyScreen />;
  }

  useEffect(() => {
    // Skip if already initialized (React StrictMode causes double effect)
    if (hasInitialized.current) {
      console.log(
        "[StoreInitializer] Skipping duplicate initialization (StrictMode)"
      );
      return;
    }
    hasInitialized.current = true;

    const init = async () => {
      const totalStart = performance.now();
      console.log("=== [StoreInitializer] Starting initialization ===");
      try {
        let stepStart = performance.now();
        console.log("[StoreInitializer] Initializing settings...");
        await initializeSettings();
        console.log(
          `[StoreInitializer] Settings initialized ✓ (${(performance.now() - stepStart).toFixed(2)}ms)`
        );

        stepStart = performance.now();
        console.log("[StoreInitializer] Initializing theme...");
        initializeTheme();
        console.log(
          `[StoreInitializer] Theme initialized ✓ (${(performance.now() - stepStart).toFixed(2)}ms)`
        );

        stepStart = performance.now();
        console.log("[StoreInitializer] Initializing LLM store...");
        await initializeLLM();
        console.log(
          `[StoreInitializer] LLM store initialized ✓ (${(performance.now() - stepStart).toFixed(2)}ms)`
        );

        stepStart = performance.now();
        console.log("[StoreInitializer] Initializing chat title listener...");
        initializeTitleUpdateListener();
        console.log(
          `[StoreInitializer] Chat title listener initialized ✓ (${(performance.now() - stepStart).toFixed(2)}ms)`
        );

        setIsInitialized(true);
        const totalDuration = (performance.now() - totalStart).toFixed(2);
        console.log(
          `[StoreInitializer] All stores initialized successfully ✓ (Total: ${totalDuration}ms)`
        );

        // Close splash screen and show main window
        stepStart = performance.now();
        await invoke("close_splashscreen");
        console.log(
          `[StoreInitializer] Splash screen closed (${(performance.now() - stepStart).toFixed(2)}ms)`
        );

        // Load API keys asynchronously in background (non-blocking)
        // This allows the UI to show immediately while Stronghold initializes
        // On first run, Stronghold initialization takes 38+ seconds due to Argon2 hashing
        console.log("[StoreInitializer] Loading API keys in background...");
        loadAllApiKeys().catch((error: unknown) => {
          console.warn(
            "[StoreInitializer] Background API keys load failed (this is normal on first run):",
            error
          );
        });
      } catch (err) {
        console.error("!!! [StoreInitializer] INITIALIZATION FAILED !!!", err);
        setError(err instanceof Error ? err : new Error("Unknown error"));

        // Still close splash screen on error to show error UI
        await invoke("close_splashscreen").catch(console.error);
      }
    };

    init();
  }, []);

  const handleRetry = async () => {
    setError(null);
    setIsInitialized(false);

    try {
      await initializeSettings();
      initializeTheme();
      await initializeLLM();
      setIsInitialized(true);
    } catch (err) {
      console.error("Retry failed:", err);
      setError(err instanceof Error ? err : new Error("Unknown error"));
    }
  };

  if (error) {
    return <InitializationError error={error} onRetry={handleRetry} />;
  }

  if (!isInitialized) {
    return null;
  }

  return <>{children}</>;
}

interface InitializationErrorProps {
  error: Error;
  onRetry: () => void;
}

function InitializationError({ error, onRetry }: InitializationErrorProps) {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4 p-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-destructive">
          Initialization Error
        </h1>
        <p className="mt-2 text-muted-foreground">
          Failed to load application settings
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{error.message}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        Retry
      </button>
    </div>
  );
}

function NativeOnlyScreen() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-6 p-6">
      <div className="text-center flex flex-col items-center justify-center gap-2">
        <h1 className="text-2xl font-bold">Native App Required</h1>
        <p className="max-w-md text-muted-foreground">
          This application is designed to run as a native desktop or mobile app.
          It cannot run in a web browser.
        </p>
        <p className="text-sm text-muted-foreground">
          Please download and install the native application for your platform.
        </p>
      </div>
    </div>
  );
}
