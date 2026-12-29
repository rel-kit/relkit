/** Snapshots, writes and restores transaction-owned files and lock artifacts using the creator filesystem service; rollback preserves original bytes and modes. */

import { atomicWriteEffect, ensureParentEffect, collision } from "./generator-file-writes.js";
import { observeExecution } from "relkit/contracts/operation";

import { dirname, relative, resolve, sep } from "node:path";
import { Cause, Effect, Exit } from "effect";
import { ADD_FAILURE_CODES, AddScaffoldError, type ScaffoldFileOperation } from "./add-types.js";
import { GeneratorFileSystem } from "./generator-filesystem.js";
import { hasErrno } from "./generator-errors.js";
import type { FileSnapshot } from "./add-transaction-files.types.js";
import { recordCleanupFailure } from "./generator-cleanup.js";
export type { FileSnapshot } from "./add-transaction-files.types.js";
/**
 * Resolves one relative operation while rejecting broad and escaping paths.
 * @param root - Absolute project root.
 * @param path - Planned source-relative path.
 * @returns Safe absolute destination.
 */
export function operationPath(root: string, path: string): string {
  const absolute = resolve(root, path);
  const local = relative(root, absolute);
  if (local === "" || local === ".." || local.startsWith(`..${sep}`))
    throw new AddScaffoldError(
      ADD_FAILURE_CODES.collision,
      `Scaffold path escapes the project: ${path}`,
    );
  return absolute;
}
/** The files an install may write. */
const LOCKFILES = [
  "bun.lock",
  "bun.lockb",
  "pnpm-lock.yaml",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
] as const;

/**
 * Lists the lockfiles an install in the project may change. A workspace keeps its own at its root.
 * @param root - Absolute project root.
 * @returns Every name in the project, and those of the nearest folder above it that has one.
 */
const lockfilesEffect = Effect.fn("ScaffoldFiles.lockfiles")(function* (root: string) {
  const fs = yield* GeneratorFileSystem;
  const inFolder = (folder: string) => LOCKFILES.map((name) => resolve(folder, name));
  const existing = (folder: string) =>
    Effect.filter(inFolder(folder), (path) =>
      Effect.map(fs.metadata(path), (metadata) => metadata !== undefined),
    );
  let folder = root;
  let found = yield* existing(folder);
  while (found.length === 0 && dirname(folder) !== folder) {
    folder = dirname(folder);
    found = yield* existing(folder);
  }

  return [...inFolder(root), ...found];
});

/**
 * Snapshots bytes and modes, including the lockfiles when installation is required.
 * @param root - Absolute project or owned resource root.
 * @param operations - Ordered planned create/update file operations.
 * @param includeLock - Whether an install may change a lockfile.
 * @returns Original bytes/modes for touched files and the lockfiles, read with bounded concurrency.
 */
export const snapshotFilesEffect = Effect.fn("ScaffoldFiles.snapshot")(
  function* (root: string, operations: readonly ScaffoldFileOperation[], includeLock: boolean) {
    const fs = yield* GeneratorFileSystem;
    const paths = new Set(operations.map((operation) => operationPath(root, operation.path)));
    if (includeLock) {
      for (const path of yield* lockfilesEffect(root)) paths.add(path);
    }
    return yield* Effect.forEach(
      [...paths],
      (path) =>
        Effect.gen(function* () {
          const metadata = yield* fs.metadata(path);
          if (metadata === undefined) return { path };
          if (metadata.kind !== "file") return yield* collision(`${path} is not a regular file.`);
          return { path, content: yield* fs.readBytes(path), mode: metadata.mode };
        }),
      { concurrency: 4 },
    );
  },
  (effect) => observeExecution("generator", "transaction.files.snapshot", effect),
);
/**
 * Validates every destination before any transaction write, retaining deterministic error order.
 * @param root - Absolute project or owned resource root.
 * @param operations - Ordered planned create/update file operations.
 * @returns Completion when every ordered operation passes path/action/collision preflight.
 */
export const validateOperationActionsEffect = Effect.fn("ScaffoldFiles.validate")(
  function* (root: string, operations: readonly ScaffoldFileOperation[]) {
    const fs = yield* GeneratorFileSystem;
    const seen = new Set<string>();
    yield* Effect.forEach(operations, (operation) =>
      Effect.gen(function* () {
        const path = operationPath(root, operation.path);
        if (seen.has(path))
          return yield* collision(`Scaffold plan contains duplicate path ${operation.path}.`);
        seen.add(path);
        const exists = (yield* fs.metadata(path)) !== undefined;
        if (operation.action === "create" && exists)
          return yield* collision(`${operation.path} already exists.`);
        if (operation.action === "update" && !exists)
          return yield* collision(`${operation.path} does not exist.`);
      }),
    );
  },
  (effect) => observeExecution("generator", "transaction.files.validate", effect),
);
/**
 * Applies planned files in order; each temporary atomic-write asset has its own scope.
 * @param root - Absolute project or owned resource root.
 * @param operations - Ordered planned create/update file operations.
 * @param createdDirectories - Directories owned by this transaction.
 * @returns Completion after all ordered atomic writes and owned temporary-file cleanup settle.
 */
export const applyFileOperationsEffect = Effect.fn("ScaffoldFiles.apply")(
  function* (
    root: string,
    operations: readonly ScaffoldFileOperation[],
    createdDirectories: Set<string>,
  ) {
    yield* Effect.forEach(operations, (operation) =>
      Effect.gen(function* () {
        const path = operationPath(root, operation.path);
        yield* ensureParentEffect(root, dirname(path), createdDirectories);
        yield* atomicWriteEffect(path, operation.content, operation.mode);
      }),
    );
  },
  (effect) => observeExecution("generator", "transaction.files.apply", effect),
);
/**
 * Restores all touched files even when one restoration fails, then removes only owned empty directories.
 * @param snapshots - Pre-mutation bytes and permission snapshots.
 * @param createdDirectories - Directories owned by this transaction.
 * @returns Completion after every restoration and owned directory cleanup attempt; failures retain secondary evidence.
 */
export const restoreFilesEffect = Effect.fn("ScaffoldFiles.restore")(
  function* (snapshots: readonly FileSnapshot[], createdDirectories: ReadonlySet<string>) {
    const fs = yield* GeneratorFileSystem;
    const exits = yield* Effect.forEach([...snapshots].reverse(), (snapshot) =>
      Effect.exit(
        snapshot.content === undefined
          ? fs.remove(snapshot.path, { force: true })
          : atomicWriteEffect(snapshot.path, snapshot.content, snapshot.mode),
      ),
    );
    const directoryExits = yield* Effect.forEach(
      [...createdDirectories].sort((a, b) => b.length - a.length),
      (path) =>
        Effect.exit(
          fs.removeDirectory(path).pipe(
            Effect.catchIf(
              (cause) => hasErrno(cause, "ENOENT") || hasErrno(cause, "ENOTEMPTY"),
              () => Effect.void,
            ),
          ),
        ),
    );
    const failures = [...exits, ...directoryExits].filter(Exit.isFailure);
    const first = failures[0];
    if (first !== undefined) {
      for (const failure of failures.slice(1))
        yield* recordCleanupFailure(first, "rollback", Cause.squash(failure.cause));
      return yield* Effect.failCause(first.cause);
    }
  },
  (effect) => observeExecution("generator", "transaction.files.restore", effect),
);

export {
  snapshotFiles,
  validateOperationActions,
  applyFileOperations,
  restoreFiles,
} from "./add-transaction-files-compat.js";
