import { RouterProvider, createRouter } from "@tanstack/react-router";
import { attachConsole } from "@tauri-apps/plugin-log";
import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "sonner";

import { StoreInitializer } from "@/components/store-initializer";
import { ThemeProvider } from "@/components/ThemeProvider";

import { routeTree } from "./routeTree.gen";
import "./styles/globals.css";
// Initialize i18n before React renders
import "./lib/i18n";

// Attach console to forward Rust logs to browser devtools
attachConsole();

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Loading fallback for i18n Suspense
function I18nLoadingFallback() {
  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="animate-pulse text-muted-foreground">Loading...</div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Suspense fallback={<I18nLoadingFallback />}>
      <StoreInitializer>
        <ThemeProvider>
          <RouterProvider router={router} />
          <Toaster
            position="bottom-right"
            richColors
            closeButton
            toastOptions={{
              classNames: {
                toast: "font-sans",
                title: "text-sm font-medium",
                description: "text-xs",
              },
            }}
          />
        </ThemeProvider>
      </StoreInitializer>
    </Suspense>
  </React.StrictMode>
);
