import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: resolve(import.meta.dirname, "../.."),
  test: {
    // Projects mode resolves `include` from `dir`, not from `root`.
    dir: resolve(import.meta.dirname, "../.."),
    environment: "node",
    include: ["tests/pdfs/**/*.test.{ts,tsx}"],
    // A render loads the engine's WASM once per file; a cold load is slower than the default.
    testTimeout: 30_000,
  },
});
