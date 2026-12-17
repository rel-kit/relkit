/**
 * Decides whether `relkit build` has anything to do (design D11). A successful build records in
 * `.relkit/cache/build.json` the key of its production check (build identity, inputs and the
 * environment it read), its type-check digest (D10), a hash of every file under `public/`, which
 * the build copies, and a hash of every file it wrote. The next build is up to date when the key
 * and the type-check digest of the current files equal the record's and every file under
 * `public/` and under the output directory still has its recorded hash: then it runs no check,
 * compiler or bundler. A record that does not parse or verify is removed and is a miss. The
 * files are listed with `node:fs` synchronously, as the check's input inventory lists its own.
 */
import { readdirSync, readlinkSync, type Dirent } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Array, Effect, Option, Order, Schema } from "effect";
import { cliPromise, cliTry } from "../cli-errors.js";
import { CliCache } from "./cache.service.js";
import { sha256 } from "./cache-hash.js";
import { CACHE_FORMAT } from "./cache.schemas.js";
import { checkKeyEffect } from "./check-cache.js";
import { environmentDigest } from "./check-environment.js";
import { buildRecordFileJson, buildRecordJson } from "./build-record.schemas.js";
import type { BuildRecord, BuildRecordTarget } from "./build-record.types.js";
import { typecheckDigestEffect } from "./typecheck-digest.js";
import type { TypecheckDigestRecord } from "./typecheck-cache.types.js";

/** The record's path inside the cache directory. */
export const BUILD_RECORD_FILE = "build.json";

/**
 * Compares the current project and output with the last recorded build.
 * @param target - Project, output directory, runtime and configuration module.
 * @returns The recorded result when nothing changed; none otherwise.
 */
export const upToDateBuildEffect = Effect.fn("Cache.upToDateBuild")(function* (
  target: BuildRecordTarget,
) {
  const maybeRecord = yield* readBuildRecordEffect(target.projectRoot);
  if (Option.isNone(maybeRecord)) return Option.none<BuildRecord["result"]>();
  const record = maybeRecord.value;
  if (record.runtime !== target.runtime || record.buildDirectory !== target.buildDirectory)
    return Option.none<BuildRecord["result"]>();
  const key = yield* checkKeyEffect({ ...target, mode: "production" });
  const sameCheck =
    key.identity === record.identity &&
    key.inputs === record.inputs &&
    environmentDigest(record.environment.names) === record.environment.digest;
  if (!sameCheck) return Option.none<BuildRecord["result"]>();
  const { identity, sources } = key;
  const { generatedDirectory, buildDirectory } = record.typecheck;
  const digest = yield* typecheckDigestEffect({
    projectRoot: target.projectRoot,
    mode: "production",
    identity,
    sources,
    generatedDirectory,
    ...(buildDirectory === undefined ? {} : { buildDirectory }),
  });
  if (!Option.contains(digest, record.typecheck.digest))
    return Option.none<BuildRecord["result"]>();
  // The build copies `public/` into its output, so a changed asset makes it run.
  const publicFiles = yield* outputHashesEffect(join(target.projectRoot, "public"));
  const files = yield* outputHashesEffect(target.buildDirectory);
  const unchanged = sameLines(publicFiles, record.publicFiles) && sameLines(files, record.files);
  return unchanged ? Option.some(record.result) : Option.none<BuildRecord["result"]>();
});

/**
 * Compares two sorted line lists.
 * @param left - Current lines.
 * @param right - Recorded lines.
 * @returns True when both hold the same lines in the same order.
 */
function sameLines(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((line, at) => line === right[at]);
}

/**
 * Records a successful build.
 * @param request - The build's target, the digest its type-check ran under, and its result.
 * @returns Completion; nothing is recorded when the production check's stored entry is not the
 *   one this build used, and a failed write is logged only.
 */
export const storeBuildRecordEffect = Effect.fn("Cache.storeBuildRecord")(function* (request: {
  readonly target: BuildRecordTarget;
  readonly typecheck: TypecheckDigestRecord;
  readonly result: BuildRecord["result"];
}) {
  const { target, typecheck } = request;
  const cache = yield* CliCache;
  const slot = { projectRoot: target.projectRoot, mode: "production" } as const;
  const maybeEntry = yield* cache.entry(slot).pipe(Effect.orElseSucceed(() => Option.none()));
  if (Option.isNone(maybeEntry) || maybeEntry.value.identity !== typecheck.identity) return;
  const { identity, inputs, environment } = maybeEntry.value;
  const files = yield* outputHashesEffect(target.buildDirectory);
  const publicFiles = yield* outputHashesEffect(join(target.projectRoot, "public"));
  const record: BuildRecord = {
    runtime: target.runtime,
    buildDirectory: target.buildDirectory,
    identity,
    inputs,
    environment,
    typecheck,
    publicFiles,
    files,
    result: request.result,
  };
  const text = JSON.stringify(record);
  yield* cache
    .writeRecord({
      projectRoot: target.projectRoot,
      file: BUILD_RECORD_FILE,
      text: `${JSON.stringify({ format: CACHE_FORMAT, record: text, hash: sha256(text) })}\n`,
    })
    .pipe(
      Effect.catchTag("CliAdapterError", (error) =>
        Effect.logDebug("The build was not recorded in the cache.", error.message),
      ),
    );
});

/**
 * Reads and verifies the build record.
 * @param projectRoot - Absolute project root.
 * @returns The record; none when absent, and none after removing one that does not verify.
 */
const readBuildRecordEffect = Effect.fn("Cache.readBuildRecord")(function* (projectRoot: string) {
  const cache = yield* CliCache;
  const file = { projectRoot, file: BUILD_RECORD_FILE };
  const maybeText = yield* cache
    .readRecord(file)
    .pipe(Effect.orElseSucceed(() => Option.none<string>()));
  if (Option.isNone(maybeText)) return Option.none<BuildRecord>();
  const maybeRecord = yield* verifiedRecord(maybeText.value);
  if (Option.isNone(maybeRecord))
    return yield* cache
      .removeRecord(file)
      .pipe(Effect.ignore, Effect.as(Option.none<BuildRecord>()));

  return maybeRecord;
});

/**
 * Parses the record file and verifies the record against its hash.
 * @param text - The file's text.
 * @returns The record; none when it does not parse, is of another format, or fails its hash.
 */
const verifiedRecord = Effect.fn("Cache.verifyBuildRecord")(function* (text: string) {
  const maybeStored = yield* Schema.decodeUnknownEffect(buildRecordFileJson)(text).pipe(
    Effect.option,
  );
  if (Option.isNone(maybeStored)) return Option.none<BuildRecord>();
  const stored = maybeStored.value;
  if (stored.format !== CACHE_FORMAT || sha256(stored.record) !== stored.hash)
    return Option.none<BuildRecord>();
  return yield* Schema.decodeUnknownEffect(buildRecordJson)(stored.record).pipe(Effect.option);
});

/**
 * Hashes every file under an output directory.
 * @param directory - Absolute output directory.
 * @returns Sorted `<relative path> <sha256>` lines, a link as `<path> -> <target>`; an absent
 *   directory has none.
 */
const outputHashesEffect = Effect.fn("Cache.outputHashes")(function* (directory: string) {
  const entries = yield* cliTry("cache.outputFiles", () => outputEntries(directory, ""));
  const lines = yield* Effect.forEach(
    entries,
    ({ path, link }) =>
      link === undefined
        ? cliPromise("cache.hashOutput", (signal) =>
            readFile(join(directory, path), { signal }),
          ).pipe(
            Effect.map((bytes) => `${path} ${sha256(bytes)}`),
            Effect.orElseSucceed(() => `${path} absent`),
          )
        : Effect.succeed(`${path} -> ${link}`),
    { concurrency: 16 },
  );

  return Array.sort(lines, Order.String);
});

/**
 * Lists the files and links under a directory.
 * @param root - Absolute directory.
 * @param relative - Path below it being listed.
 * @returns Each file's relative path, and each link's target.
 */
function outputEntries(
  root: string,
  relative: string,
): readonly { readonly path: string; readonly link?: string }[] {
  let listed: readonly Dirent[];
  try {
    listed = readdirSync(join(root, relative), { withFileTypes: true });
  } catch {
    return [];
  }
  return listed.flatMap((entry) => {
    const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
    if (entry.isSymbolicLink()) return [{ path, link: readlinkSync(join(root, path)) }];
    if (entry.isDirectory()) return outputEntries(root, path);
    return [{ path }];
  });
}
