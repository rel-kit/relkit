/**
 * The development generation kept in `.relkit/cache/generation/<key>/` (design D8, task 4.1 of
 * `fast-start-and-build`). A development stage links its graph, OpenAPI document, manifests and
 * `server/` directory to the kept generation instead of writing them; the kept files are written
 * only when the key is new, `files.json` is missing or damaged, or a file no longer matches its
 * hash there. The framework module links inside `server/` are checked on every stage and replaced
 * in place when they lead elsewhere, so a project that moved runs against its own `node_modules`
 * while a server already running on the generation keeps its links; `public` is copied each time.
 */
import { dirname, join } from "node:path";
import { Array, Effect, Option, Schema } from "effect";
import { canonicalJson } from "relkit/contracts";
import { writeAtomic } from "../cache/cache-files.js";
import { sha256, sha256Lines } from "../cache/cache-hash.js";
import { runningCliIdentity } from "../cache/check-identity.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { linkFrameworkModules } from "./build-module-links.js";
import { writeBuildMetadata, writeBuildServer } from "./build-stage-files.js";
import { deadStageRecords, liveKeptGenerations, stageRecord } from "./build-stage-live.js";
import type { BuildStageCohort, BuildStageInputs } from "./build.types.js";

/** Kept generations, newest first beyond which older ones are removed. */
const KEPT = 3;

/** Hex digits of a kept generation's key. */
const KEY_LENGTH = 32;

/** Entries of a stage that come from the kept generation. */
const LINKED = [
  "application.graph.json",
  "openapi.json",
  "package.json",
  "manifest.json",
  "server",
];
const INDEX = "files.json";
/** The index: each kept file's hash by its path inside the generation. */
const keptIndex = Schema.fromJsonString(Schema.Record(Schema.String, Schema.String));

/**
 * Tells whether a development stage can come from a kept generation: one with no job workers
 * and no PDF files, whose staged files depend only on the stage's location.
 * @param input - Stage inputs.
 * @param cohort - Loaded cohort.
 * @returns Whether the stage links a kept generation.
 */
export function keepsGeneration(
  input: BuildStageInputs,
  cohort: Pick<BuildStageCohort, "graph" | "jobsManifest">,
): boolean {
  return (
    input.options.mode === "development" &&
    input.options.bundleInputInventory === undefined &&
    cohort.jobsManifest === undefined &&
    !cohort.graph.nodes.some((node) => node.kind === "pdf")
  );
}

/**
 * Names the `server/` directory of a kept generation for the manifest's relative imports. Every key
 * has the same length, so the imports are the same from each; Node resolves a linked module from
 * its real path, so they must hold there, not in the stage that links it.
 * @param projectRoot - Project root.
 * @returns A directory at the depth of every kept `server/`.
 */
export function keptServerDirectory(projectRoot: string): string {
  return join(projectRoot, ".relkit", "cache", "generation", "0".repeat(KEY_LENGTH), "server");
}

/**
 * Fills a development stage from the kept generation, writing the generation first when it is
 * missing or changed.
 * @param input - Stage inputs.
 * @param cohort - Loaded cohort.
 * @returns Completion; filesystem failures stay typed.
 */
export const stageKeptGeneration = Effect.fn("Project.keptGeneration")(function* (
  input: BuildStageInputs,
  cohort: BuildStageCohort,
) {
  const files = yield* CliFileSystem;
  const root = join(input.projectRoot, ".relkit", "cache", "generation");
  const kept = join(root, generationKey(input, cohort));
  const index = yield* intactIndex(kept);
  // Written again on reuse, so its time says when the generation was last used.
  if (Option.isSome(index))
    yield* writeAtomic(files, { path: join(kept, INDEX), text: index.value });
  else yield* writeKept(input, cohort, kept);
  yield* files.mkdir(input.stage);
  for (const name of LINKED) yield* files.symlink(join(kept, name), join(input.stage, name));
  // A running server of the same generation imports through these links: only wrong ones change.
  yield* linkFrameworkModules(files, join(kept, "server", "node_modules"), input.projectRoot);
  yield* copyPublic(input);
  yield* recordStage(input, kept);
  yield* pruneKept({ projectRoot: input.projectRoot, current: kept });
});

/**
 * Records the stage in the kept generation it links, so pruning and `relkit cache clear` keep the
 * generation while the stage's server may run, and drops the records of stages that are gone.
 * @param input - Stage inputs; the stage is filled in `stage` and published at `buildDirectory`.
 * @param kept - Kept generation directory.
 */
const recordStage = Effect.fn("Project.keptGenerationRecord")(function* (
  input: BuildStageInputs,
  kept: string,
) {
  const files = yield* CliFileSystem;
  const dead = yield* deadStageRecords(kept);
  yield* Effect.forEach(dead, (record) => files.remove(record), { discard: true });

  const record = stageRecord(kept, { published: input.buildDirectory, filled: input.stage });
  // Renamed into place, so another session dropping dead records never reads it half-written.
  const writing = `${record.path}.${process.pid}`;
  yield* files.mkdir(dirname(record.path));
  yield* files.writeText(writing, record.text);
  yield* files.rename(writing, record.path);
});

/**
 * Names a kept generation by everything its files are made from.
 * @param input - Stage inputs; the outputs and configuration of the accepted check.
 * @param cohort - Activation identity and tooling.
 * @returns Hex key.
 */
function generationKey(input: BuildStageInputs, cohort: BuildStageCohort): string {
  const outputs = Object.entries(input.checked.outputs)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, text]) => `${name} ${sha256(typeof text === "string" ? text : "")}`);
  return sha256Lines([
    `cli ${runningCliIdentity()}`,
    `runtime ${input.options.runtime ?? "default"}`,
    `activation ${canonicalJson(cohort.activationFingerprint)}`,
    `tooling ${canonicalJson(cohort.tooling)}`,
    `dependencies ${canonicalJson(cohort.productionDependencies)}`,
    ...outputs,
  ]).slice(0, KEY_LENGTH);
}

/**
 * Checks every file of a kept generation against its recorded hash.
 * @param kept - Kept generation directory.
 * @returns The index text when all files are present and unchanged; none when the index is
 *   missing, damaged or empty, or any file differs.
 */
const intactIndex = Effect.fn("Project.keptGenerationIntact")(function* (kept: string) {
  const files = yield* CliFileSystem;
  const none = Option.none<string>();
  if (!(yield* files.exists(join(kept, INDEX)))) return none;
  const read = yield* files.readText(join(kept, INDEX)).pipe(Effect.option);
  if (Option.isNone(read)) return none;
  const recorded = Schema.decodeUnknownOption(keptIndex)(read.value);
  if (Option.isNone(recorded)) return none;
  const entries = Object.entries(recorded.value);
  if (Array.isReadonlyArrayEmpty(entries)) return none;
  const matches = yield* Effect.forEach(
    entries,
    ([name, hash]) =>
      files.readText(join(kept, name)).pipe(
        Effect.map((text) => sha256(text) === hash),
        Effect.orElseSucceed(() => false),
      ),
    { concurrency: 8 },
  );

  return matches.every(Boolean) ? read : none;
});

/**
 * Writes a kept generation and its index from the accepted check.
 * @param input - Stage inputs.
 * @param cohort - Loaded cohort.
 * @param kept - Kept generation directory.
 */
const writeKept = Effect.fn("Project.keptGenerationWrite")(function* (
  input: BuildStageInputs,
  cohort: BuildStageCohort,
  kept: string,
) {
  const files = yield* CliFileSystem;
  yield* files.remove(kept);
  const at = { ...input, stage: kept };
  const keptCohort = { ...cohort, serverDirectory: join(kept, "server") };
  yield* files.mkdir(keptCohort.serverDirectory);
  yield* files.writeText(join(kept, "application.graph.json"), `${canonicalJson(cohort.graph)}\n`);
  yield* files.writeText(join(kept, "openapi.json"), input.checked.outputs.openapi || "{}\n");
  yield* writeBuildServer(at, keptCohort);
  yield* writeBuildMetadata(at, keptCohort);
  const names = yield* files.files(kept, ["*.json", "server/*"]);
  const hashes = yield* Effect.forEach(
    names.filter((name) => name !== INDEX),
    (name) => files.readText(join(kept, name)).pipe(Effect.map((text) => [name, sha256(text)])),
    { concurrency: 8 },
  );
  yield* writeAtomic(files, {
    path: join(kept, INDEX),
    text: `${JSON.stringify(Object.fromEntries(hashes))}\n`,
  });
});

/**
 * Copies the project's `public` directory into the stage, as a written stage has it.
 * @param input - Stage inputs.
 */
const copyPublic = Effect.fn("Project.keptGenerationPublic")(function* (input: BuildStageInputs) {
  const files = yield* CliFileSystem;
  const target = join(input.stage, "public");
  yield* files.mkdir(target);
  const source = join(input.projectRoot, "public");
  if (yield* files.exists(source)) yield* files.copy(source, target);
});

/**
 * Removes kept generations beyond the newest few by last use. The generation just used and every
 * generation a development session's stage still links, whose server may be running, stay.
 * @param request - Project root and the generation just used.
 */
export const pruneKept = Effect.fn("Project.keptGenerationPrune")(function* (request: {
  readonly projectRoot: string;
  readonly current: string;
}) {
  const files = yield* CliFileSystem;
  const root = join(request.projectRoot, ".relkit", "cache", "generation");
  const live = yield* liveKeptGenerations(request.projectRoot);
  const indexes = yield* files.files(root, [`*/${INDEX}`]);
  const dated = yield* Effect.forEach(indexes, (index) =>
    files.stat(join(root, index)).pipe(
      Effect.map((stats) => ({
        directory: join(root, index.split("/")[0] ?? ""),
        at: stats.mtimeMs,
      })),
    ),
  );
  const older = dated
    .filter((entry) => entry.directory !== request.current)
    .sort((left, right) => right.at - left.at)
    .slice(KEPT - 1)
    .filter((entry) => !live.has(entry.directory));
  yield* Effect.forEach(older, (entry) => files.remove(entry.directory), { discard: true });
});
