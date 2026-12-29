import path from "node:path";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@repo/globe", "@repo/orbit", "@repo/store", "@repo/ui"],
  turbopack: { root: path.join(import.meta.dirname, "../..") },
  // The globe canvas owns a WebGL context; double-mounting it in development is wasteful.
  reactStrictMode: false,
  poweredByHeader: false
};

export default nextConfig;
