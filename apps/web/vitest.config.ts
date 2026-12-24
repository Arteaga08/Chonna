import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const root = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react()],
  // tsconfig keeps `jsx: preserve` for Next; tests need the automatic runtime compiled.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": root("./src"),
      // `server-only` throws outside a Next server bundle; tests run in plain Node.
      "server-only": root("./src/test/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
  },
});
