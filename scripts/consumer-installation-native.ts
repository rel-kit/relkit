/**
 * Reads manifest bytes, canonical paths and allocated file sizes for the external
 * consumer collector. Each native call is interruptible and bounded, and names its path when it is
 * slow or fails; no package code runs and symlink targets outside the consumer are rejected.
 */
import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { createRequire } from "node:module";
import { isAbsolute, join, relative } from "node:path";
import { Data, Effect, Schema } from "effect";
import { ConsumerManifest } from "./consumer-installation.schemas.js";
import type { PackageSize } from "./consumer-installation.types.js";

/** Operational collection failure with the original native diagnostic retained. */
export class ConsumerInspectionError extends Data.TaggedError("ConsumerInspectionError")<{
  /** Fixed collector stage used to identify the failed measurement. */
  readonly operation: string;
  /** Safe stage description for command-line reporting. */
  readonly message: string;
  /** Original foreign failure wrapped for Error.cause inspection; never raw-logged. */
  readonly cause: Error;
}> {}

/**
 * Constructs a typed invalid-input/artifact failure before native work begins.
 * @param operation - Stable collector stage that rejected the input.
 * @param message - Safe actionable explanation containing no credentials.
 * @returns Expected collector failure with a normalized diagnostic cause.
 */
export function consumerInputFailure(operation: string, message: string): ConsumerInspectionError {
  return new ConsumerInspectionError({ operation, message, cause: new Error(message) });
}

/** How long one native call may take before it is logged, and before it fails. */
export interface InspectionStepLimits {
  readonly slowMs: number;
  readonly failMs: number;
}

/** A filesystem call takes milliseconds; these limits only catch one that never settles. */
export const FILESYSTEM_STEP_LIMITS: InspectionStepLimits = { slowMs: 10_000, failMs: 120_000 };

/**
 * Adapts one native operation. It stays interruptible, so a caller's timeout can end it. With
 * `limits`, it logs the call while it is pending past `slowMs` and fails it, naming the call and its
 * path, past `failMs`; the consumer inspection's filesystem calls pass {@link FILESYSTEM_STEP_LIMITS}.
 * @typeParam A - Exact native return value.
 * @param operation - Bounded diagnostic stage.
 * @param run - Lazy finite native call.
 * @param detail - The file or path the call reads, named in the log and the failure.
 * @param limits - Step limits; omitted for work that may legitimately take long, such as packing.
 * @returns Its lazy result or a cause-preserving collection failure.
 */
export function inspectionNative<A>(
  operation: string,
  run: () => Promise<A>,
  detail?: string,
  limits?: InspectionStepLimits,
) {
  const step = detail === undefined ? operation : `${operation} ${detail}`;
  const native = Effect.tryPromise({
    try: () => {
      if (limits === undefined) return run();
      const slow = setTimeout(
        () => process.stderr.write(`Consumer inspection is still waiting on ${step}\n`),
        limits.slowMs,
      );
      slow.unref();
      return run().finally(() => clearTimeout(slow));
    },
    catch: (cause) =>
      new ConsumerInspectionError({
        operation,
        message: `Consumer inspection failed: ${operation}`,
        cause: new Error(`Consumer inspection failed: ${step}`, { cause }),
      }),
  });
  if (limits === undefined) return native;
  return native.pipe(
    Effect.timeoutOrElse({
      duration: limits.failMs,
      orElse: () =>
        Effect.fail(
          consumerInputFailure(
            operation,
            `Consumer inspection step did not settle within ${limits.failMs} ms: ${step}`,
          ),
        ),
    }),
  );
}

/**
 * Reads package metadata without importing its executable entrypoint.
 * @param directory - Physical package root.
 * @returns Decoded dependency declarations or an actionable read/decode failure.
 */
export const readConsumerManifest = Effect.fn("ConsumerInstallation.manifest")(function* (
  directory: string,
) {
  const manifest = join(directory, "package.json");
  const text = yield* inspectionNative(
    "manifest.read",
    () => readFile(manifest, "utf8"),
    manifest,
    FILESYSTEM_STEP_LIMITS,
  );
  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ConsumerManifest))(text);
});

/**
 * Resolves a package from its actual importer's native search paths.
 * @param root - Canonical external consumer root.
 * @param directory - Consumer or selected adapter context.
 * @param name - Declared package name.
 * @returns Its contained physical directory or undefined when absent.
 */
export const resolveConsumerPackage = Effect.fn("ConsumerInstallation.resolve")(function* (
  root: string,
  directory: string,
  name: string,
) {
  const require = createRequire(join(directory, "package.json"));
  // Bun aliases ws to a built-in; declared installed metadata still needs native search paths.
  const search = require.resolve.paths(name) ?? require.resolve.paths(`${name}/package.json`) ?? [];
  for (const base of search) {
    const candidate = join(base, name);
    const location = yield* inspectionNative(
      "package.resolve",
      () =>
        realpath(candidate).catch((cause) => {
          if (cause instanceof Error && "code" in cause && cause.code === "ENOENT")
            return undefined;
          throw cause;
        }),
      candidate,
      FILESYSTEM_STEP_LIMITS,
    );
    if (location === undefined) continue;
    const child = relative(root, location);
    if (child === ".." || child.startsWith("../") || isAbsolute(child))
      return yield* new ConsumerInspectionError({
        operation: "package.containment",
        message: `Dependency resolves outside consumer: ${name}`,
        cause: new Error(`Dependency resolves outside consumer: ${name}`),
      });
    return location;
  }
  return undefined;
});

/**
 * Measures one package's own files without following nested package symlinks.
 * @param directory - Canonical installed package root.
 * @param allocated - Shared device/inode identities already attributed in this closure.
 * @returns Logical/allocated bytes and exact native binary paths.
 */
export const measurePackage = Effect.fn("ConsumerInstallation.measure")(function* (
  directory: string,
  allocated = new Set<string>(),
) {
  let logicalBytes = 0,
    physicalBytes = 0;
  const nativeFiles: string[] = [],
    pending = [directory];
  for (const current of pending) {
    const entries = yield* inspectionNative(
      "package.entries",
      () => readdir(current, { withFileTypes: true }),
      current,
      FILESYSTEM_STEP_LIMITS,
    );
    for (const entry of entries) {
      if (entry.name === "node_modules") continue;
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        pending.push(path);
        continue;
      }
      if (!entry.isFile()) continue;
      const info = yield* inspectionNative(
        "package.stat",
        () => lstat(path),
        path,
        FILESYSTEM_STEP_LIMITS,
      );
      logicalBytes += info.size;
      const identity = `${info.dev}:${info.ino}`;
      if (!allocated.has(identity)) physicalBytes += info.blocks * 512;
      allocated.add(identity);
      if (/\.(?:node|dylib|so|dll)$/.test(path)) nativeFiles.push(path);
    }
  }
  return { logicalBytes, physicalBytes, nativeFiles: nativeFiles.sort() } satisfies PackageSize;
});
