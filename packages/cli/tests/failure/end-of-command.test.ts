/** The end of a command: every failure, the cleanup after it, the outcome and the stop line. */
import { Cause } from "effect";
import { expect, test } from "vitest";
import { createFailure } from "relkit/diagnostics/failure";
import { thrownOf } from "../../src/cli-cause-evidence.js";
import { recordOf } from "../../src/cli-failure.js";
import { halfDone, outcomeOf } from "../../src/cli-outcome.js";
import { invocationPresentation } from "../../src/cli-presentation.js";
import { invocationForm } from "../../src/cli-reporter.js";
import { failSignal, runCli } from "../../src/main.js";

function presentation(command: string, args: readonly string[] = [], terminal = true) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const io = {
    stdout: (line: string) => stdout.push(line),
    stderr: (line: string) => stderr.push(line),
  };
  const form = { ...invocationForm(args, { ci: true }), terminal, columns: 80, color: false };
  const closing = { io, closed: () => false };

  return { ...invocationPresentation({ closing, form, command }), stdout, stderr };
}

const active = new AbortController().signal;
const evidence = [{ operation: "db.close", cause: Cause.fail(new Error("socket is gone")) }];

test("both failures of one cause print, the second as a cause of the first", () => {
  const first = Object.assign(new Error("The check failed."), { code: "RELKIT_CHECK_FAILED" });
  const second = new Error("The lock was not released.");
  const thrown = thrownOf(Cause.combine(Cause.fail(first), Cause.die(second)));
  expect(thrown).toBe(first);
  expect(JSON.stringify(recordOf(thrown))).toContain("The lock was not released.");
});

test("a failure prints before its cleanup failure, and the outcome is last", () => {
  const { cleanup, settle, stderr } = presentation("build");
  cleanup(evidence);
  expect(settle({ thrown: new Error("no space") }, active)).toBe(1);
  const text = stderr.join("\n");
  const order = ["no space", "RELKIT_CLI_CLEANUP_FAILED", "Nothing was built."];
  const places = order.map((part) => text.indexOf(part));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((left, right) => left - right));
  expect(text.trimEnd().endsWith("Nothing was built.")).toBe(true);
});

test("under --json the failure is the one document, and the cleanup goes to standard error", () => {
  const { cleanup, settle, stdout, stderr } = presentation("build", ["--json"], false);
  cleanup(evidence);
  settle({ thrown: new Error("no space") }, active);
  expect(stdout).toHaveLength(1);
  expect(JSON.parse(stdout[0]!)).toMatchObject({ ok: false });
  expect(JSON.parse(stderr[0]!)).toMatchObject({ error: { code: "RELKIT_CLI_CLEANUP_FAILED" } });
});

test.each([
  ["check", 1, "The project did not pass the check."],
  ["build", 1, "Nothing was built."],
  ["dev", 1, "The development server is not running."],
  ["start", 1, "The server is not running."],
  ["doctor", 1, "`relkit doctor` did not finish."],
  ["check", 2, "`relkit check` did nothing."],
])("%s that ends with %i says: %s", (command, exitCode, outcome) => {
  expect(outcomeOf({ command, exitCode, reported: false })).toBe(outcome);
});

test("a stopped command prints the stop line and no outcome", () => {
  const { settle, stderr } = presentation("check");
  expect(settle({ thrown: failSignal("SIGINT") }, AbortSignal.abort(failSignal("SIGINT")))).toBe(
    130,
  );
  expect(stderr).toEqual(["Stopped."]);
});

test("a cancelled `db migrate up` says what may already be applied", async () => {
  const controller = new AbortController();
  controller.abort(failSignal("SIGINT"));
  const stderr: string[] = [];
  const status = await runCli(["db", "migrate", "up"], {
    io: { stdout: () => undefined, stderr: (line) => stderr.push(line) },
    signal: controller.signal,
    installSignalHandlers: false,
  });
  expect(status).toBe(130);
  expect(stderr).toEqual(["Stopped.", halfDone("db")]);
});

test("a failure the command reported survives an error in its cleanup", () => {
  const { reporter, settle, stderr } = presentation("env", [], false);
  reporter.failure(createFailure({ code: "RELKIT_ENV_FAILED", message: "PORT is missing." }));
  settle({ thrown: new Error("the watcher is gone") }, active);
  const text = stderr.join("\n");
  expect(text).toContain("RELKIT_ENV_FAILED");
  expect(text).toContain("the watcher is gone");
});

test("what a migration finished prints, however the command ended", () => {
  const { reporter, settle, stdout } = presentation("db");
  reporter.output({ applied: 3 }, "Applied 3 migrations.");
  expect(stdout).toEqual([]);
  settle({ thrown: new Error("the pool did not close") }, active);
  expect(stdout).toEqual(["Applied 3 migrations."]);
});

test("a failure after a result leaves one JSON document on standard output", () => {
  const { reporter, settle, stdout, stderr } = presentation("graph", ["--json"], false);
  reporter.output({ nodes: [] });
  settle({ thrown: new Error("late") }, active);
  expect(stdout).toHaveLength(1);
  expect(JSON.parse(stderr[0]!)).toMatchObject({ ok: false, error: { message: "late" } });
});

test("a cancelled question is a stop", () => {
  const { settle, stderr } = presentation("add");
  const thrown = Object.assign(new Error("Scaffolding was cancelled."), {
    code: "RELKIT_ADD_CANCELLED",
    exitCode: 130,
  });
  expect(settle({ thrown }, active)).toBe(130);
  expect(stderr).toEqual(["Stopped."]);
});

test("a stopped `db migrate status` has applied nothing", () => {
  expect(halfDone("db", ["db", "migrate", "status"])).toBeUndefined();
  expect(halfDone("migrate", ["migrate"])).toBeUndefined();
  expect(halfDone("migrate", ["migrate", "--write"])).toContain("may already be changed");
  expect(halfDone("migrate", ["migrate", "--rollback=a"])).toContain("may already be changed");
  expect(halfDone("db", ["db", "migrate", "up"])).toContain("may already be applied");
});

test.each([[["--json"]], [[]]])("a password in a worker's words is masked (%s)", (args) => {
  const { reporter, settle, stdout, stderr } = presentation("db", args, false);
  const words = "connect postgres://app:hunter2@db/main failed";
  const cause = { code: "RELKIT_DB_CONFIG", message: words };
  reporter.failure(
    createFailure({ code: "RELKIT_DB_MIGRATE_FAILED", message: words, causes: [cause] }),
  );
  settle({ exitCode: 1 }, active);
  const text = [...stdout, ...stderr].join("\n");
  expect(text).toContain("RELKIT_DB_MIGRATE_FAILED");
  expect(text).not.toContain("hunter2");
});
