import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The agent routes must never be statically optimized: they read env vars
  // and hold a per-instance response cache.
  experimental: {},
};

export default nextConfig;
