import type { NextConfig } from "next";

const codespaces = ["*.app.github.dev"]; // GitHub Codespaces serves the app from this host

const config: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: codespaces,
  experimental: {
    serverActions: { allowedOrigins: codespaces, bodySizeLimit: "6mb" }, // 5 MB file + form fields
  },
};

export default config;
