import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Database suites run only against a database named explicitly in the shell
// (CI sets DATABASE_URL to its throwaway Postgres service). Without this,
// importing @prisma/client loads `.env` and the integration tests would write
// to whatever database `.env` points at, possibly a shared or production one.
// An empty value wins, because dotenv never overrides an existing key.
// To run them locally: DATABASE_URL=postgresql://... npm run test:integration
const dbEnv: Record<string, string> = {};
for (const key of ["DATABASE_URL", "DIRECT_URL", "DATABASE_URL_UNPOOLED"]) {
  if (!process.env[key]) dbEnv[key] = "";
}

/**
 * Vitest configuration.
 *
 * - Path alias `@/*` mirrors Next.js so `import ... from "@/lib/utils"` works
 *   in tests.
 * - The default environment is `node` (unit tests); component tests opt into
 *   `jsdom` per-file via the `// @vitest-environment jsdom` docblock.
 * - `tests/setup.ts` registers jest-dom matchers for DOM-based tests only.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside a React Server Component bundle. Tests are
      // not that bundle, so alias it to a no-op stub to allow importing (and
      // unit-testing) server modules directly.
      "server-only": fileURLToPath(new URL("./tests/mocks/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    setupFiles: ["tests/setup.ts"],
    globals: true,
    restoreMocks: true,
    env: dbEnv,
  },
});