/**
 * `relkit check` keeps the code of an error that carries one the diagnostics catalog has. A code
 * that is only in the words of an error stays there, under `RELKIT_CHECK_FAILED`.
 */
import { expect, test } from "bun:test";
import { mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codedFailure } from "relkit/diagnostics/failure";
import {
  failureDiagnostic,
  failurePlace,
  loadFailure,
} from "../src/commands/check-failure-code.js";
import { safeMessage } from "../src/commands/check-redaction.js";

test("a code is read from the error, not from the start of its message", () => {
  const message = "providers.email has a job adapter.";
  const failure = codedFailure({ code: "RELKIT_PROVIDER_CATEGORY", message });

  expect(failureDiagnostic(message, failure).code).toBe("RELKIT_PROVIDER_CATEGORY");
  expect(failureDiagnostic(`RELKIT_PROVIDER_CATEGORY: ${message}`).code).toBe(
    "RELKIT_CHECK_FAILED",
  );
});

test("an unknown code keeps the whole message under RELKIT_CHECK_FAILED", () => {
  const diagnostic = failureDiagnostic("RELKIT_MADE_UP: something broke.");
  expect(diagnostic.code).toBe("RELKIT_CHECK_FAILED");
  expect(diagnostic.message).toContain("RELKIT_MADE_UP: something broke.");
});

test("a record gives the code, both values and its own fix", () => {
  const failure = codedFailure({
    code: "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION",
    message: "The export's contract has format 9; this relkit reads format 1.",
    found: "9",
    expected: "1",
    fix: { text: "Upgrade relkit.", command: "bun add relkit@latest" },
  });

  expect(
    loadFailure({ code: "RELKIT_EVALUATOR_IMPORT_FAILED", message: failure.message, failure }),
  ).toEqual({
    code: "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION",
    severity: "error",
    message: failure.message,
    found: "9",
    expected: "1",
    suggestion: "Upgrade relkit. Run `bun add relkit@latest`.",
  });
});

test("a module that failed without a RelKit code keeps the evaluator's", () => {
  expect(
    loadFailure({ code: "RELKIT_EVALUATOR_IMPORT_FAILED", message: "x is undefined" }),
  ).toEqual({
    code: "RELKIT_EVALUATOR_IMPORT_FAILED",
    severity: "error",
    message: "x is undefined",
  });
});

test("an error thrown while a project file loads names the file and the line", () => {
  const thrown = new Error("config broke");
  thrown.stack = "Error: config broke\n    at /app/relkit.config.ts:18:11";

  expect(
    failureDiagnostic(thrown.message, undefined, undefined, failurePlace(thrown, "/app")),
  ).toMatchObject({ code: "RELKIT_CHECK_FAILED", file: "relkit.config.ts", line: 18, column: 11 });
  expect(failurePlace(thrown, "/elsewhere")).toEqual({});
});

test("a missing module names the importing line, without the query RelKit adds", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "relkit-place-")));
  try {
    const config = join(root, "relkit.config.ts");
    await writeFile(config, 'import { defineApp } from "relkit/config";\nimport "gone-pkg";\n');
    const missing = Object.assign(new Error("Cannot find package 'gone-pkg'"), {
      specifier: "gone-pkg",
      referrer: `${config}?relkit_check=1`,
    });

    const place = { file: "relkit.config.ts", line: 2, column: 1 };
    expect(failurePlace(missing, root)).toEqual(place);

    const link = `${root}-link`;
    await symlink(root, link);
    try {
      expect(failurePlace(missing, link)).toEqual(place);
      expect(safeMessage(new Error(`from ${config}`), link)).toBe(
        "from <project>/relkit.config.ts",
      );
    } finally {
      await rm(link);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a file of a dependency is no place to look", () => {
  const thrown = new Error("broke");
  thrown.stack = "Error: broke\n    at /app/node_modules/effect/dist/core.js:520:3";

  expect(failurePlace(thrown, "/app")).toEqual({});
});

test("a missing module that only the folder of the project imports has no place", () => {
  const missing = Object.assign(new Error("Cannot find module 'gone' from '/app'"), {
    specifier: "gone",
    referrer: "/app",
  });
  missing.stack = "";

  expect(failurePlace(missing, "/app")).toEqual({});
});

test("the words of an error leave out the query RelKit adds to the import of the config", () => {
  const thrown = new Error("Cannot find 'gone' from /app/relkit.config.ts?relkit_check=cli-1f-2.");

  expect(safeMessage(thrown, "/app")).toBe("Cannot find 'gone' from <project>/relkit.config.ts.");
});
