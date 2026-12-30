/** Acquires rollback and marker ownership before any scaffold source mutation. */

import { randomUUID } from "node:crypto";
import { join, relative, sep } from "node:path";
import { Cause, Effect, Exit } from "effect";

import { type ScaffoldPlan } from "create-relkit/add-types";
import { restoreFilesEffect, snapshotFilesEffect } from "create-relkit/add-transaction-files";
import type { FileSnapshot } from "create-relkit/add-transaction-files";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";

import type { ApplyScaffoldContext } from "./add-transaction.types.js";
import { recordCleanupFailure } from "create-relkit/generator-cleanup";

export const acquireScaffoldTransaction = Effect.fn("ScaffoldTransaction.acquire")(function* (
  plan: ScaffoldPlan,
  context: ApplyScaffoldContext,
  installRequired: boolean,
) {
  const fs = yield* GeneratorFileSystem;
  return yield* Effect.acquireRelease(
    Effect.gen(function* () {
      const snapshots = yield* snapshotFilesEffect(
        plan.projectRoot,
        plan.operations,
        installRequired,
      );
      const marker = join(
        plan.projectRoot,
        `.relkit-scaffold-${globalThis.process.pid}-${randomUUID()}.tmp`,
      );
      yield* fs.write(marker, "", { flag: "wx" });
      return { snapshots, marker, createdDirectories: new Set<string>() };
    }),
    (owned, exit) => {
      const recordFailure =
        (operation: "rollback" | "marker", files: readonly string[]) =>
        (cause: Cause.Cause<unknown>) =>
          // Read now: a stop may arrive while the files are being restored.
          recordCleanupFailure(exit, operation, Cause.squash(cause), {
            files,
            ...(context.signal?.aborted ? { owner: context.signal } : {}),
          });

      return Effect.gen(function* () {
        if (Exit.isFailure(exit)) {
          yield* restoreFilesEffect(owned.snapshots, owned.createdDirectories).pipe(
            Effect.catchCause((cause) =>
              leftoversEffect(plan.projectRoot, owned).pipe(
                Effect.flatMap((files) => recordFailure("rollback", files)(cause)),
              ),
            ),
          );
        }

        yield* fs
          .remove(owned.marker, { force: true })
          .pipe(
            Effect.catchCause(recordFailure("marker", [relative(plan.projectRoot, owned.marker)])),
          );
      });
    },
  );
});

/**
 * Finds what a failed rollback did not bring back: changed files, and new folders with none of them.
 * @param root - Absolute project root.
 * @param owned - What the files held before the transaction, and the folders it made.
 * @returns Paths relative to the project; one that cannot be read counts as changed.
 */
const leftoversEffect = Effect.fn("ScaffoldTransaction.leftovers")(function* (
  root: string,
  {
    snapshots,
    createdDirectories,
  }: {
    readonly snapshots: readonly FileSnapshot[];
    readonly createdDirectories: ReadonlySet<string>;
  },
) {
  const fs = yield* GeneratorFileSystem;
  const changed = yield* Effect.filter(snapshots, ({ path, content }) =>
    fs.metadata(path).pipe(
      Effect.flatMap((metadata) =>
        metadata === undefined || content === undefined
          ? Effect.succeed(metadata !== undefined || content !== undefined)
          : Effect.map(fs.readBytes(path), (bytes) => !Buffer.from(bytes).equals(content)),
      ),
      Effect.catch(() => Effect.succeed(true)),
    ),
  );

  const folders = yield* Effect.filter([...createdDirectories], (folder) =>
    fs.metadata(folder).pipe(
      Effect.map((metadata) => metadata !== undefined),
      Effect.catch(() => Effect.succeed(true)),
    ),
  );
  const files = changed.map(({ path }) => path);
  const empty = folders.filter((folder) =>
    [...files, ...folders].every((path) => !path.startsWith(`${folder}${sep}`)),
  );

  return [...files, ...empty].map((path) => relative(root, path));
});
