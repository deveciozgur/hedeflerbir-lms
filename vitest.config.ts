import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for the framework-free domain layer (src/modules/*/domain). No DB, no Next.js runtime.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
