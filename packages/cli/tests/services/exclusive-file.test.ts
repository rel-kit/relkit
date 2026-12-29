import { cleanupLines } from "../../src/cli-cleanup-presentation.js";
import { expect, it } from "@effect/vitest";
import { Effect, Exit, Layer } from "effect";
import { cliCleanupFailures } from "../../src/cli-cleanup-evidence.js";
import { writeExclusiveEffect } from "../../src/services/filesystem-exclusive.js";
import { cleanupLayer } from "../../src/services/cleanup.service.js";
import { runCliEffect } from "../../src/cli-runtime.js";

it.live("exclusive open collision leaves the pre-existing native path untouched", () =>
  Effect.gen(function* () {
    let removed = false;
    const collision = Object.assign(new Error("EEXIST"), { code: "EEXIST" });
    const exit = yield* Effect.exit(
      writeExclusiveEffect("/owned", "content", 0o600, {
        open: async () => {
          throw collision;
        },
        remove: async () => {
          removed = true;
        },
      }).pipe(Effect.provide(cleanupLayer)),
    );
    expect(Exit.isFailure(exit)).toBe(true);
    expect(removed).toBe(false);
  }),
);

it.live(
  "partial write cleanup closes and removes only the acquired path while retaining secondary failures",
  () =>
    Effect.gen(function* () {
      const primary = new Error("Write failed after exclusive open.");
      const close = new Error("Close failed.");
      const rollback = new Error("Owned unlink failed.");
      const calls: string[] = [];
      const rejected = yield* Effect.promise(() =>
        runCliEffect(
          writeExclusiveEffect("/owned", "content", 0o600, {
            open: async () => ({
              writeFile: async () => {
                calls.push("write");
                throw primary;
              },
              close: async () => {
                calls.push("close");
                throw close;
              },
            }),
            remove: async () => {
              calls.push("remove");
              throw rollback;
            },
          }),
          cleanupLayer,
        ).catch((error: unknown) => error),
      );
      expect(rejected).toBe(primary);
      expect(calls).toEqual(["write", "close", "remove"]);
      expect(cliCleanupFailures(primary).map((issue) => issue.operation)).toEqual([
        "filesystem.exclusive.close",
        "filesystem.exclusive.rollback",
      ]);
    }),
);

it.live(
  "primitive native write failure keeps its exact value and emits secondary cleanup evidence",
  () =>
    Effect.gen(function* () {
      const stderr: string[] = [];
      const rejected = yield* Effect.promise(() =>
        runCliEffect(
          writeExclusiveEffect("/owned", "content", 0o600, {
            open: async () => ({
              writeFile: async () => {
                throw "primitive write failure";
              },
              close: async () => {
                throw new Error("Native close failed.");
              },
            }),
            remove: async () => {
              throw new Error("Native owned rollback failed.");
            },
          }),
          cleanupLayer,
          undefined,
          (issues) => cleanupLines(issues, true).forEach((line) => stderr.push(line)),
        ).catch((error: unknown) => error),
      );
      expect(rejected).toBe("primitive write failure");
      expect(
        JSON.parse(stderr[0]!).fields.issues.map((issue: { operation: string }) => issue.operation),
      ).toEqual(["filesystem.exclusive.close", "filesystem.exclusive.rollback"]);
    }),
);
