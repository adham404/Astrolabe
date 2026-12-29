import path from "node:path";

import type { NextConfig } from "next";

// Clerk needs both keys; with only one, every page would fail instead of just sign-in.
const authEnabled = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
);

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_AUTH_ENABLED: String(authEnabled) },
  transpilePackages: ["@repo/globe", "@repo/orbit", "@repo/store", "@repo/ui"],
  turbopack: { root: path.join(import.meta.dirname, "../..") },
  // The globe canvas owns a WebGL context; double-mounting it in development is wasteful.
  reactStrictMode: false,
  poweredByHeader: false
};

export default nextConfig;
