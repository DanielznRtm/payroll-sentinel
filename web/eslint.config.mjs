import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

// Tests use the real server and database (AGENTS.md), so nothing in them may be replaced.
const noMocks = Object.fromEntries(
  ["mock", "doMock", "mockObject", "importMock", "fn", "spyOn", "stubGlobal"].map((method) => [
    method,
    "No mocks in tests: use the real server and database (AGENTS.md).",
  ]),
);

export default defineConfig([
  { files: ["**/*.{js,mjs,ts,mts,tsx}"], plugins: { js }, extends: ["js/recommended"] },
  ...nextVitals,
  ...nextTs, // after js/recommended: turns off the rules that TypeScript itself checks
  { rules: { "@typescript-eslint/no-unused-vars": "error" } }, // a warning would not fail CI
  {
    files: ["test/**"],
    plugins: { vitest },
    rules: { ...vitest.configs.recommended.rules, "vitest/no-restricted-vi-methods": ["error", noMocks] },
  },
  prettier, // last: turns off the rules that would conflict with Prettier
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
