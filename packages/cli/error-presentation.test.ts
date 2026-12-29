/** Every terminal failure prints its code, what happened, the next step and a docs link. */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { createDiagnostic, formatDiagnostic } from "relkit/diagnostics";
import { errorLines, getCliHelpModel, runCli, toFailure } from "./src/main.js";

const empty = await mkdtemp(join(tmpdir(), "relkit-error-presentation-"));
afterAll(() => rm(empty, { recursive: true, force: true }));

async function failure(argv: readonly string[]) {
  const stderr: string[] = [];
  const stdout: string[] = [];
  const code = await runCli(argv, {
    installSignalHandlers: false,
    io: { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) },
  });
  return { code, stderr: stderr.join("\n").replaceAll(empty, "<empty>"), stdout };
}

test("creation errors", () => {
  const destination = join(empty, "app");
  const created = spawnSync(
    "bun",
    [
      "src/bin.ts",
      "create",
      "app",
      "--directory",
      destination,
      "--template",
      "agent",
      // No release records a template without its examples, so this stays untested whatever
      // templates the table records.
      "--no-examples",
      "--no-install",
      "--no-git",
      "--strict",
    ],
    { cwd: import.meta.dirname, encoding: "utf8" },
  );
  expect({
    code: created.status,
    stderr: created.stderr
      .replace(/RelKit [\d.]+ for an? \w+ project created on \w+ [\d.]+/u, "<versions>")
      .replace(/Tested: .+?\. See /u, "Tested: <combinations>. See ")
      .trim(),
  }).toMatchSnapshot();
  expect(existsSync(join(destination, "package.json"))).toBe(false);
});

test("check errors", async () => {
  expect(await failure(["check", "--project-root", empty])).toMatchSnapshot();
  const diagnostic = createDiagnostic({
    code: "RELKIT_SCHEMA_UNAVAILABLE",
    severity: "error",
    message:
      "input cannot produce deterministic JSON Schema: Schema does not expose a deterministic projection.",
    file: "src/services/orders/functions/create-order.function.ts",
    line: 6,
    column: 3,
  });
  expect(formatDiagnostic(diagnostic, {})).toMatchSnapshot();
});

test("dev errors", async () => {
  expect(await failure(["dev", "--port", "70000"])).toMatchSnapshot();
});

test("a removed command names the step that replaces it", async () => {
  for (const argv of [["deploy"], ["deploy", "up", "--stack", "development"]]) {
    const result = await failure(argv);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('RELKIT_UNKNOWN_COMMAND: Unknown command "deploy".\n');
    expect(result.stderr).toContain("\n    relkit docker\n");
  }
  for (const argv of [["local"], ["local", "up", "--detach"]]) {
    const result = await failure(argv);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('RELKIT_UNKNOWN_COMMAND: Unknown command "local".\n');
    expect(result.stderr).toContain("relkit docker");
    expect(result.stderr).toContain("docker compose up -d");
  }
});

test("every RelKit code gets a docs link, known codes also get the next step", () => {
  expect(errorLines("RELKIT_DEV_USAGE", "Port must be between 0 and 65535.")).toEqual([
    "RELKIT_DEV_USAGE: Port must be between 0 and 65535.",
    expect.stringMatching(/^ {2}next: .+/u),
    "  docs: https://relkit.dev/docs/errors/relkit-dev-usage",
  ]);
  expect(
    errorLines(
      "RELKIT_CREATE_UNTESTED",
      "Untested. See https://relkit.dev/docs/errors/relkit-create-untested",
    ).at(-1),
  ).toMatch(/^ {2}next: /u);
  expect(errorLines("EACCES", "Permission denied")).toEqual(["EACCES: Permission denied"]);
});

test("a message that wraps another error's next step and docs link gets no second set", () => {
  const wrapped = [
    "The project check failed with the new files in place, so the changes were not kept.",
    "src/a.ts:1:1 - error RELKIT_ID_INVALID: Bad ID.",
    "  next: Rename it.",
    "  docs: https://relkit.dev/docs/errors/relkit-id-invalid",
  ].join("\n");
  expect(errorLines("RELKIT_ADD_VALIDATION_FAILED", wrapped)).toEqual([
    `RELKIT_ADD_VALIDATION_FAILED: ${wrapped}`,
  ]);
  expect(errorLines("RELKIT_ADD_VALIDATION_FAILED", "bad check\n  next: Report it.")).toEqual([
    "RELKIT_ADD_VALIDATION_FAILED: bad check\n  next: Report it.",
    "  docs: https://relkit.dev/docs/errors/relkit-add-validation-failed",
  ]);
});

test("start without a build names the missing build and `relkit build`", async () => {
  const result = await failure(["start", "--project-root", empty]);
  expect(result.code).toBe(1);
  expect(result.stdout).toEqual([]);
  expect(result.stderr).toBe(
    [
      "RELKIT_START_BUILD_MISSING: No build found in <empty>/.relkit/build",
      "  next: Run `relkit build` in the project and wait for it to succeed, then run `relkit start` again.",
      "  docs: https://relkit.dev/docs/errors/relkit-start-build-missing",
    ].join("\n"),
  );
  expect(result.stderr).not.toContain("ENOENT");
});

test("native error codes are never printed as RelKit codes", () => {
  const native = Object.assign(new Error("EACCES: permission denied, open 'x'"), {
    code: "EACCES",
  });
  expect(toFailure(native, new AbortController().signal)).toMatchObject({
    code: "RELKIT_INTERNAL_ERROR",
    message: "EACCES: permission denied, open 'x'",
    exitCode: 1,
  });
  const coded = Object.assign(new Error("Port is invalid."), { code: "RELKIT_DEV_USAGE" });
  expect(toFailure(coded, new AbortController().signal)).toMatchObject({
    code: "RELKIT_DEV_USAGE",
    message: "Port is invalid.",
  });
});

const available = getCliHelpModel("test")
  .commands.map(({ name }) => name)
  .join(", ");
test("an unknown command is reported as unknown with the available commands", async () => {
  const result = await failure(["nosuch"]);
  expect(result.code).toBe(2);
  expect(result.stdout).toEqual([]);
  expect(result.stderr).toBe(
    [
      'RELKIT_UNKNOWN_COMMAND: Unknown command "nosuch".',
      `  next: Available commands: ${available}.`,
      "  docs: https://relkit.dev/docs/errors/relkit-unknown-command",
    ].join("\n"),
  );
});

test("a near miss keeps the parser's suggestion", async () => {
  const result = await failure(["devv"]);
  expect(result.code).toBe(2);
  expect(result.stderr.split("\n").slice(0, 4)).toEqual([
    'RELKIT_UNKNOWN_COMMAND: Unknown command "devv".',
    "  next: Did you mean this command?",
    "    relkit dev",
    `  Available commands: ${available}.`,
  ]);
});

test("an unknown subcommand lists that command's subcommands", async () => {
  const none = await failure(["graph", "nosuch"]);
  expect(none.code).toBe(2);
  expect(none.stderr.split("\n")[0]).toBe(
    'RELKIT_UNKNOWN_COMMAND: Unknown subcommand "nosuch" for "relkit graph".',
  );
  expect(none.stderr).toContain("\n  next: Available subcommands: print, check, diff.\n");
  const near = await failure(["graph", "prnt"]);
  expect(near.stderr).toContain("Did you mean this command?\n    relkit graph print\n");
});
