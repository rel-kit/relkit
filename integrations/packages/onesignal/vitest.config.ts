/** Runs the adapter's tests on Bun and on Node. The `bun:test` scenarios have a file of their own. */
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: resolve(import.meta.dirname, "../../.."),
  test: {
    include: ["integrations/packages/onesignal/tests/**/*.test.ts"],
    exclude: ["**/*.bun.test.ts"],
  },
});
