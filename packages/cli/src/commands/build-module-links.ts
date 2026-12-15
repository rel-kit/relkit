/** Gives generated imports explicit framework and selected consumer module roots. */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { DependencySource } from "relkit/provider/dependencies";
import { cliAdapterError } from "../cli-errors.js";
import { cleanupEffect } from "../services/cleanup.service.js";
import type { FileSystemCapabilities } from "../services/filesystem.types.js";

/** These packages are fixed imports emitted by the framework server producer. */
const FRAMEWORK_PACKAGES = ["effect", "relkit"] as const;

/**
 * Links fixed framework dependencies only; external integrations use native consumer resolution.
 * @param files - Build-owned filesystem capabilities.
 * @param directory - Owned stage's module directory.
 * @param projectRoot - Actual consuming application root.
 * @returns A scope-owned directory removed after the bundler physically settles.
 */
export const linkBuildModules = Effect.fn("Project.buildModuleLinks")(function* (
  files: FileSystemCapabilities,
  directory: string,
  projectRoot: string,
) {
  yield* Effect.acquireRelease(files.mkdir(directory), () =>
    cleanupEffect("build.moduleLink.remove", files.remove(directory)),
  );
  yield* linkFrameworkModules(files, directory, projectRoot);
});

/**
 * Links the framework packages the generated server imports into a module directory that
 * outlives the call; a development generation runs its TypeScript entry against it. A link that
 * already leads to the package is left as it is.
 * @param files - Build-owned filesystem capabilities.
 * @param directory - Module directory, created if missing.
 * @param projectRoot - Actual consuming application root, preferred for resolution.
 * @returns Completion after every link exists.
 */
export const linkFrameworkModules = Effect.fn("Project.frameworkModuleLinks")(function* (
  files: FileSystemCapabilities,
  directory: string,
  projectRoot: string,
) {
  const source = yield* DependencySource;
  yield* files.mkdir(directory);
  const producer = dirname(fileURLToPath(import.meta.url));
  for (const name of FRAMEWORK_PACKAGES) {
    const identity =
      (yield* source
        .resolve(name, projectRoot)
        .pipe(Effect.mapError((cause) => cliAdapterError("build.frameworkDependency", cause)))) ??
      (yield* source
        .resolve(name, producer)
        .pipe(Effect.mapError((cause) => cliAdapterError("build.frameworkDependency", cause))));
    if (identity === null)
      return yield* cliAdapterError(
        "build.frameworkDependency",
        new Error(`Build producer dependency ${name} is missing.`),
      );
    const target = join(directory, name);
    if (yield* sameDirectory(files, target, identity.root)) continue;
    yield* files.mkdir(dirname(target));
    // Made beside it and renamed over it: a process importing through the link never misses it.
    const temporary = `${target}.link-${process.pid}-${Date.now().toString(36)}`;
    yield* files.symlink(identity.root, temporary);
    yield* files.rename(temporary, target);
  }
});

/**
 * Tells whether a path already leads to a directory.
 * @param files - Filesystem capabilities.
 * @param path - Link or directory, which may be missing or dangling.
 * @param directory - Directory it should lead to.
 * @returns Whether both resolve to the same directory.
 */
function sameDirectory(files: FileSystemCapabilities, path: string, directory: string) {
  return Effect.all([files.stat(path), files.stat(directory)]).pipe(
    Effect.map(([actual, expected]) => actual.dev === expected.dev && actual.ino === expected.ino),
    Effect.orElseSucceed(() => false),
  );
}
