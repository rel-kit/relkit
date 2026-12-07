import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: resolve(import.meta.dirname, "../.."),
  test: {
    // Projects mode resolves `include` from `dir`, not from `root`.
    dir: resolve(import.meta.dirname, "../.."),
    include: ["tests/database/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/database/**/*.ts"],
      exclude: ["src/database/**/*.types.ts", "src/database/index.ts"],
      reporter: ["text-summary", "json"],
      reportsDirectory: "coverage/database",
      thresholds: { statements: 85, branches: 75, functions: 85, lines: 85 },
    },
  },
});
