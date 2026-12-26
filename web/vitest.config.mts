import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: "test/server.ts",
    expect: { requireAssertions: true }, // a test whose expect never runs fails
  },
});
