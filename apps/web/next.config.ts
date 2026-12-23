import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Minimal output for the Docker image; tracing root is the monorepo root so
  // packages/shared and pnpm's node_modules (outside apps/web) are included.
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
