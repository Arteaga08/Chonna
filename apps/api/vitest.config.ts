import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Each file boots its own in-memory mongod; cap forks to avoid CPU contention timeouts.
    poolOptions: { forks: { maxForks: 4 } },
  },
});
