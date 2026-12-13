import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: resolve(import.meta.dirname, "../.."),
  test: {
    // Projects mode resolves `include` from `dir`, not from `root`.
    dir: resolve(import.meta.dirname, "../.."),
    environment: "node",
    include: ["tests/emails/**/*.test.ts"],
    // These two mock the engine modules for the whole Bun process and run under `bun test`.
    exclude: ["tests/emails/loaded-modules.test.ts", "tests/emails/inspector-examples.test.ts"],
  },
});
