import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export → deployable to Cloudflare Pages
  output: "export",
  // The intro is a single page; no need for trailing-slash rewriting
  trailingSlash: false,
};

export default nextConfig;
