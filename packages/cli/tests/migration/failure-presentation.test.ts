/** Preserves mixed Effect causes and redacts native adapter details at the migration result boundary. */
import { expect, it } from "@effect/vitest";
import { Cause, Effect, Exit } from "effect";
import { reporterOf } from "../../src/cli-reporter.js";
import { cliAdapterError, CliFailureError } from "../../src/cli-errors.js";
import { reportMigrationFailure } from "../../src/commands/migrate-failure.js";
import type { CliCommandContext } from "../../src/main-support.js";

/**
 * Builds borrowed result sinks for pure presentation assertions.
 * @param output - Caller-owned serialized result buffer.
 * @returns The unchanged CLI command presentation contract.
 */
function context(output: string[]): CliCommandContext {
  return {
    command: "migrate",
    args: ["layout"],
    json: true,
    signal: new AbortController().signal,
    log: () => undefined,
    reporter: reporterOf({
      output: (value) => {
        output.push(JSON.stringify(value));
      },
      failure: () => undefined,
    }),
  };
}

it.effect("does not recover a recognized failure mixed with a defect or interruption", () =>
  Effect.gen(function* () {
    const failure = new CliFailureError({
      code: "RELKIT_LAYOUT_CONFLICT",
      message: "owned conflict",
      exitCode: 1,
    });
    for (const sibling of [Cause.die(new Error("private defect")), Cause.interrupt()]) {
      const output: string[] = [];
      const cause = Cause.combine(Cause.fail(failure), sibling);
      const result = yield* Effect.exit(
        reportMigrationFailure(cause, context(output), "RELKIT_LAYOUT_FAILED"),
      );
      expect(Exit.isFailure(result)).toBe(true);
      if (Exit.isFailure(result)) expect(result.cause).toEqual(cause);
      expect(output).toEqual([]);
    }
  }),
);

it.effect("shows a native failure with its reason, and masks a password in it", () =>
  Effect.gen(function* () {
    const output: string[] = [];
    const text = "connect to postgres://app:hunter2@db.test/app failed";
    const native = cliAdapterError("test.native", new Error(text));
    const reported = reportMigrationFailure(
      Cause.fail(native),
      context(output),
      "RELKIT_LAYOUT_FAILED",
    );
    expect(yield* reported).toBe(1);
    expect(output).toHaveLength(1);
    expect(output.join("")).not.toContain("hunter2");
    expect(JSON.parse(output[0] ?? "null")).toMatchObject({
      ok: false,
      status: "refused",
      verification: "not-run",
      error: {
        code: "RELKIT_LAYOUT_FAILED",
        message: expect.stringContaining("db.test/app failed"),
        docs: expect.stringContaining("relkit-layout-failed"),
      },
    });
  }),
);

it.effect("shows every failure of a cause", () =>
  Effect.gen(function* () {
    const output: string[] = [];
    const cause = Cause.combine(
      Cause.fail(cliAdapterError("test.first", new Error("first reason"))),
      Cause.fail(cliAdapterError("test.second", new Error("second reason"))),
    );
    yield* reportMigrationFailure(cause, context(output), "RELKIT_MIGRATE_FAILED");
    expect(output.join("")).toContain("first reason");
    expect(output.join("")).toContain("second reason");
  }),
);
