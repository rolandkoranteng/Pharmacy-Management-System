import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 30000,
    hookTimeout: 30000,
    exclude: [".next/**", "node_modules/**", "release/**", "dist-electron/**"],
  },
});
