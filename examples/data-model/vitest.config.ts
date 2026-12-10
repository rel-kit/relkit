/** Runs the example's runtime-neutral tests on Node; `bun test` runs them on Bun. */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@app": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: [
      "tests/data-model.test.ts",
      "tests/registration.test.ts",
      "tests/test-database.test.ts",
    ],
  },
});
