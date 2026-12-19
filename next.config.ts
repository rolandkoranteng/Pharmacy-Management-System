import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["argon2", "@prisma/client"],
  // The server code resolves paths from process.cwd() at runtime, which makes file tracing copy the whole
  // project into .next/standalone (including .env secrets, dev databases and old installers). Exclude
  // everything the runtime does not need. scripts/prepare-standalone.mjs also deletes these as a safety net.
  // argon2 loads its native binary through node-gyp-build at runtime, which file tracing cannot see.
  outputFileTracingIncludes: {
    "*": ["node_modules/node-gyp-build/**/*", "node_modules/@phc/format/**/*"],
  },
  outputFileTracingExcludes: {
    "*": [
      ".env",
      ".env.*",
      "**/*.db",
      "**/*.db-journal",
      "**/*.db-wal",
      "**/*.db-shm",
      "release/**",
      "dist-electron/**",
      "tests/**",
      "scripts/**",
      "build/**",
      "tsconfig.tsbuildinfo",
      "vitest.config.ts",
      "node_modules/electron/**",
      "node_modules/electron-builder/**",
      "node_modules/app-builder-bin/**",
      "node_modules/@electron/**",
      "node_modules/typescript/**",
      "node_modules/vitest/**",
      "node_modules/prisma/**",
    ],
  },
  images: {
    unoptimized: true,
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
