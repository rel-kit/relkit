/** Publishes recorded edits and puts the files back when that fails, naming the record if it cannot. */
import { Cause, Effect, Exit } from "effect";
import { createFailure } from "relkit/diagnostics/failure";
import { thrownOf } from "../cli-cause-evidence.js";
import type { CliFailureError } from "../cli-errors.js";
import { failWith, recordOf } from "../cli-failure.js";

const RECOVERY_FAILED = "RELKIT_MIGRATE_RECOVERY_FAILED";

const RESTORED = "Every file the command had changed was put back.";

/** A written record, and the two operations it protects. */
export interface GuardedPublication<Record extends { readonly path: string }, A, E1, E2, R1, R2> {
  /** Changes the files. */
  readonly publish: (record: Record) => Effect.Effect<A, E1, R1>;
  /** Puts back what `publish` had changed. */
  readonly restore: (record: Record) => Effect.Effect<unknown, E2, R2>;
  /** The command that undoes a record, without the record. */
  readonly rollback: string;
}

/**
 * Runs a publication under its record. After a failure or an interruption the files are put back.
 * @typeParam Record - The record of the edits.
 * @param acquire - Writes the record, before any file changes.
 * @param guarded - The publication and its undo.
 * @returns What `publish` returned. A failed restore fails with the record's path, the reason and,
 *   behind it, the failure that started it.
 */
export function publishGuarded<Record extends { readonly path: string }, A, E, E1, E2, R, R1, R2>(
  acquire: Effect.Effect<Record, E, R>,
  { publish, restore, rollback }: GuardedPublication<Record, A, E1, E2, R1, R2>,
): Effect.Effect<A, E | E1 | CliFailureError, R | R1 | R2> {
  return Effect.uninterruptibleMask((interruptible) =>
    Effect.gen(function* () {
      const record = yield* acquire;
      const published = yield* Effect.exit(interruptible(publish(record)));
      if (Exit.isSuccess(published)) {
        return published.value;
      }

      const restored = yield* Effect.exit(restore(record));
      if (Exit.isFailure(restored)) {
        return yield* Effect.fail(
          unrestored(`${rollback} ${record.path}`, record.path, [restored.cause, published.cause]),
        );
      } else if (Cause.hasInterrupts(published.cause) || Cause.hasDies(published.cause)) {
        return yield* Effect.failCause(published.cause);
      }

      return yield* Effect.fail(putBack(published.cause));
    }),
  );
}

function putBack<E>(cause: Cause.Cause<E>): CliFailureError {
  return failWith({ ...recordOf(thrownOf(cause)), outcome: RESTORED });
}

function unrestored(
  command: string,
  path: string,
  settled: readonly Cause.Cause<unknown>[],
): CliFailureError {
  const causes = settled
    .filter((cause) => !Cause.hasInterruptsOnly(cause))
    .map((cause) => recordOf(thrownOf(cause), RECOVERY_FAILED));
  const [first] = causes;

  return failWith(
    createFailure({
      // A later edit has its own code and advice; anything else kept the files from being written.
      code: first?.code.endsWith("_RECOVERY_CONFLICT") === true ? first.code : RECOVERY_FAILED,
      message: `The command stopped halfway and its changes were not undone; the migration record is ${path}.`,
      fix: { text: "Fix the cause, then undo the changes:", command },
      causes,
    }),
  );
}
