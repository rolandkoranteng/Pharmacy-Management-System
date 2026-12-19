import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Build outputs (compiled CommonJS, packaged app) — lint the TypeScript sources instead.
    "dist-electron/**",
    "release/**",
    // One-off style codemod scripts at the repo root (not part of the app).
    "barely-visible-borders.js",
    "darkmode.js",
    "revert.js",
    "soften.js",
    "soften-borders.js",
    "thin-borders.js",
  ]),
]);

export default eslintConfig;
