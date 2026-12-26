import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["isomorphic-dompurify", "jsdom"],
};

export default nextConfig;
