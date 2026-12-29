import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // This marker package throws unless a React server bundler resolves it.
      "server-only": path.resolve(import.meta.dirname, "__tests__/server-only.ts")
    }
  }
});
