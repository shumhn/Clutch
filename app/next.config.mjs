const quickMatchBackend = process.env.NEXT_PUBLIC_QUICK_MATCH_BACKEND;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return {
      beforeFiles: quickMatchBackend
        ? ["/api/pair", "/api/clutch-bot"].map((source) => ({
            source,
            destination: new URL(source, quickMatchBackend).toString(),
          }))
        : [],
      afterFiles: [],
      fallback: [],
    };
  },
  // Keep `next build` from replacing the CSS and manifests served by `next dev`.
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  webpack: (config) => {
    config.resolve.fallback = { fs: false, path: false, os: false };
    return config;
  },
};
export default nextConfig;
