import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["sql.js"],
  images: { unoptimized: true },
  devIndicators: { position: "top-right" },
};

export default nextConfig;
