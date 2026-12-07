import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** @type {import("eslint").Linter.Config[]} */
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    // The OpenRouter SDK is wrapped by src/lib/openrouter (auth, model allowlist,
    // limits, error normalisation). Everything else goes through that module.
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs}"],
    ignores: ["src/lib/openrouter/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@openrouter/sdk",
              message: "Import from @/lib/openrouter instead; only src/lib/openrouter/ may use the SDK directly.",
            },
          ],
          patterns: [
            {
              group: ["@openrouter/sdk/*"],
              message: "Import from @/lib/openrouter instead; only src/lib/openrouter/ may use the SDK directly.",
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "public/**",
  ]),
]);

export default eslintConfig;