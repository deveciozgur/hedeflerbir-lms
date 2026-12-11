import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration tests: server actions, the auth guard, authorize() and route handlers against a real, disposable
// PostgreSQL (TEST_DATABASE_URL, never the dev or production database). Files run one at a time: they share it.
export default defineConfig({
  // tsconfig keeps JSX for Next.js ("preserve"); e-mail templates imported by actions need it compiled here.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside a React Server Components build; the code under test is server code anyway.
      "server-only": fileURLToPath(new URL("./tests/integration/support/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/integration/**/*.int.test.ts"],
    environment: "node",
    globalSetup: ["tests/integration/support/global-setup.ts"],
    setupFiles: ["tests/integration/support/setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
