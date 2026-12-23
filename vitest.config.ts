import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  test: {
    include: ["{apps,packages}/*/src/**/*.test.{ts,tsx}", "db/src/**/*.test.ts"],
    // Database tests share one test database, so files run one at a time.
    fileParallelism: false,
  },
});
