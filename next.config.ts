import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["sql.js"],
  images: { unoptimized: true },
  devIndicators: { position: "top-right" },
};

export default nextConfig;
