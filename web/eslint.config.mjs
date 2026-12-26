import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: ["test/**"], plugins: { vitest }, rules: vitest.configs.recommended.rules },
  prettier, // last: turns off the rules that would conflict with Prettier
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
