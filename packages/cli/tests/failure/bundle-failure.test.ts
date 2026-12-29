/** A failed bundle keeps every error the bundler located, on Bun and on Node. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { CodedError, createFailure } from "relkit/diagnostics/failure";
import { bundleWithEsbuild } from "../../src/commands/build-bundle-esbuild.js";
import { buildFailureDiagnostics } from "../../src/commands/build-failure-diagnostics.js";
import { bunBundleError } from "../../src/commands/bundle-failure.js";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "relkit-bundle-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it("gives each error of esbuild its place", async () => {
  const directory = join(root, ".relkit-build-x");
  mkdirSync(directory);
  writeFileSync(join(directory, "index.ts"), 'import "../a.js";\n');
  writeFileSync(join(root, "a.js"), 'import "./gone.js";\nimport "./lost.js";\n');
  const error: unknown = await bundleWithEsbuild({
    directory,
    root,
    development: false,
    external: [],
    runtime: "node",
  }).catch((thrown: unknown) => thrown);

  expect(buildFailureDiagnostics(error, root)).toMatchObject([
    { code: "RELKIT_BUILD_FAILED", file: "a.js", line: 1, column: 8 },
    { code: "RELKIT_BUILD_FAILED", file: "a.js", line: 2, column: 8 },
  ]);
});

it("reads the errors of bun build when its output has colors", () => {
  const output = `\u001b[31merror\u001b[0m: \u001b[1mCould not resolve: "./gone"\u001b[0m\n    at \u001b[36m${root}/a.ts\u001b[0m:\u001b[33m3\u001b[0m:8`;

  expect(buildFailureDiagnostics(bunBundleError(output, 1), root)).toMatchObject([
    { message: 'Could not resolve: "./gone"', file: "a.ts", line: 3, column: 8 },
  ]);
});

it("keeps the whole output, without colors, when an error has no place", () => {
  const [diagnostic] = buildFailureDiagnostics(bunBundleError("\u001b[31mout of memory", 9), root);

  expect(diagnostic?.causes?.[0]).toMatchObject({
    message: "The bundler stopped with exit code 9.",
    output: { source: "bun build", text: "out of memory" },
  });
});

it("keeps an error of another kind as the cause, with its own code and causes", () => {
  const error = new CodedError({
    code: "RELKIT_OTHER",
    message: "Outer.",
    causes: [
      createFailure({ code: "RELKIT_X", message: "Inner.", where: { file: "a.ts", line: 1 } }),
    ],
  });

  expect(buildFailureDiagnostics(error, root)).toMatchObject([
    {
      code: "RELKIT_BUILD_FAILED",
      causes: [{ code: "RELKIT_OTHER", causes: [{ code: "RELKIT_X" }] }],
    },
  ]);
});
