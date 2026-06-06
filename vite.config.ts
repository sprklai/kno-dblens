import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // The @lobehub/* package family (icons, ui, fluent-emoji) ships ESM
  // entries with directory-style imports ("export * from './features'",
  // "export { default as FluentEmoji } from './FluentEmoji'") that strict
  // Node ESM rejects. Several tests verify that settings components and
  // stores load and re-export functions, but they don't actually exercise
  // any icon/UI primitives — so under vitest we stub the whole family
  // out. The stub must NOT apply to the real app (dev/build), so it's
  // gated on the test mode.
  const testOnlyAliases = mode === "test"
    ? [
        {
          find: /^@lobehub\/(icons|ui|fluent-emoji)$/,
          replacement: new URL("./src/test-stubs/empty.ts", import.meta.url).pathname,
        },
      ]
    : [];

  return {
    plugins: [
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      tsconfigPaths(),
    ],

    resolve: {
      alias: testOnlyAliases,
    },

    // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
    //
    // 1. prevent Vite from obscuring rust errors
    clearScreen: false,
    // 2. tauri expects a fixed port, fail if that port is not available
    server: {
      port: 1420,
      strictPort: true,
      host: host || false,
      hmr: host
        ? {
            protocol: "ws",
            host,
            port: 1421,
          }
        : undefined,
      watch: {
        // 3. tell Vite to ignore watching `src-tauri`
        ignored: ["**/src-tauri/**"],
      },
    },

    // Config for testing
    test: {
      coverage: {
        provider: "v8",
        reporter: ["text", "html"],
      },
    },
  };
});
