/** Detects known live RelKit development commands by their native cwd before publication. */
import { Effect } from "effect";
import { realpath } from "node:fs/promises";
import { cliOriginalError, cliPromise } from "../cli-errors.js";
import { CliProcess } from "../services/process.service.js";
import type { FailureInput } from "relkit/diagnostics/failure";
import { fail, failWith, recordOf } from "../cli-failure.js";

const UNAVAILABLE = "RELKIT_LAYOUT_PROCESS_INSPECTION_UNAVAILABLE";

/**
 * Refuses a known live dev process while leaving unrelated editors and processes alone.
 * @param root - Canonical authored root.
 * @returns Completion when no identified RelKit dev command owns this root.
 * @remarks Unknown external watchers still require the plan's explicit stop-development advice.
 */
export const assertNoActiveLayoutDev = Effect.fn("Migration.guard.dev")(function* (root: string) {
  const canonicalRoot = yield* cliPromise("migration.dev.root", () => realpath(root));
  const listing = yield* inspect(root, "ps", ["-Ao", "pid=,args="]);
  if (listing.exitCode !== 0) {
    return yield* Effect.fail(
      unavailable("ps", { output: { source: "ps", text: listing.stderr } }),
    );
  }

  for (const line of listing.stdout.split("\n")) {
    const match = /^\s*(\d+)\s+(.+)$/.exec(line);
    if (
      !match ||
      Number(match[1]) === process.pid ||
      !/(?:relkit(?:\/[^ ]+)?|bun|npm|pnpm)\s+(?:run\s+)?dev(?:\s|$)/.test(match[2] ?? "")
    )
      continue;
    const cwd = yield* inspect(root, "lsof", ["-a", "-p", String(match[1]), "-d", "cwd", "-Fn"]);
    if (
      cwd.exitCode === 0 &&
      cwd.stdout.split("\n").some((path) => path === `n${root}` || path === `n${canonicalRoot}`)
    )
      return yield* Effect.fail(
        fail(
          "RELKIT_LAYOUT_ACTIVE_DEV",
          `Stop development process ${match[1]} before migrating this root.`,
        ),
      );
  }
});

/** Runs a system tool that lists processes; one that is not installed is named. */
function inspect(cwd: string, command: string, args: readonly string[]) {
  return Effect.gen(function* () {
    return yield* (yield* CliProcess).run({ command, args, cwd });
  }).pipe(
    Effect.mapError((error) =>
      unavailable(command, { causes: [recordOf(cliOriginalError(error), UNAVAILABLE)] }),
    ),
  );
}

function unavailable(command: string, reason: Pick<FailureInput, "causes" | "output">) {
  return failWith({
    code: UNAVAILABLE,
    message: `\`${command}\` could not list the running development processes.`,
    ...reason,
  });
}
