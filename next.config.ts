import { withPayload } from "@payloadcms/next/withPayload";
import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  // sharp loads libvips from a sibling @img package at runtime; the tracer
  // misses it, so include the whole @img scope in every function bundle.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@img/**/*"],
  },
  images: {
    localPatterns: [
      {
        pathname: "/api/media/file/**",
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      ".cjs": [".cts", ".cjs"],
      ".js": [".ts", ".tsx", ".js", ".jsx"],
      ".mjs": [".mts", ".mjs"],
    };

    return webpackConfig;
  },
  turbopack: {
    root: path.dirname(fileURLToPath(import.meta.url)),
  },
};

export default withWorkflow(
  withPayload(nextConfig, { devBundleServerPackages: false }),
);
