/** What a failed step of a creation reports: findings as data, and tools passed through. */
import { expect, test } from "vitest";
import { failureOf } from "relkit/diagnostics/failure";
import { stepFailure } from "../src/step-failure.js";

const failed = (step: string, command: readonly string[], result: object) =>
  failureOf(stepFailure({ command, step, result: { exitCode: 1, ...result } }));

test("a failed install and git pass their own output through, both streams", () => {
  const install = failed("install", ["/usr/bin/pnpm", "install"], {
    stdout: "ERR_PNPM_FETCH",
    stderr: "network",
  });
  expect(install).toMatchObject({
    code: "RELKIT_CREATE_INSTALL_FAILED",
    message:
      "The new project's packages could not be installed: `pnpm install` stopped with exit code 1.",
    output: { source: "pnpm install", text: "ERR_PNPM_FETCH\nnetwork" },
  });
  expect(failed("git", ["git", "init"], { stderr: "denied" })?.output?.text).toBe("denied");
});

test("the prerequisites that failed are the causes of a failed doctor", () => {
  const checks = [
    { name: "runtime", ok: true, message: "Bun 1.4.5" },
    {
      name: "lockfile",
      ok: false,
      message: "The lockfile does not match.",
      details: { command: "bun install --frozen-lockfile", reason: ["error: changed"] },
    },
  ];
  const failure = failed("doctor", ["relkit", "doctor"], {
    stdout: JSON.stringify({ ok: false, command: "doctor", checks }),
  });
  expect(failure?.causes).toEqual([
    {
      code: "RELKIT_CREATE_DOCTOR_FAILED",
      severity: "error",
      message: "The lockfile does not match.",
      output: { source: "bun install --frozen-lockfile", text: "error: changed" },
    },
  ]);
});

test("an error in the new project is RelKit's, since the template wrote every file", () => {
  const diagnostics = [
    { code: "TS2322", severity: "error", message: "No.", file: "src/a.ts", line: 1, column: 2 },
  ];
  const failure = failed("prepare", ["relkit", "dev"], {
    stdout: JSON.stringify({ ok: false, diagnostics }),
    stderr: "warn: notice",
  });
  expect(failure).toMatchObject({
    code: "RELKIT_CREATE_PREPARE_FAILED",
    causes: [
      { where: { owner: "command" }, suggestion: expect.stringContaining("a bug in RelKit") },
    ],
    output: { text: "warn: notice" },
  });
});
