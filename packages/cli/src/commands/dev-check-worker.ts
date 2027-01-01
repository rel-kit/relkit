/**
 * The warm development checker: one process per `relkit dev` session that answers every
 * check request of the session over IPC. It checks without type-checking (a parallel
 * `tsc --watch` reports types) and evaluates through the warm evaluator, telling it which
 * sources changed since the previous check and, through the previous compilation's watch
 * dependency index (`invalidateWatchDependencies`), which descriptors depend on them.
 * Requests are answered in order; the process exits when its parent disconnects, and the
 * parent's process-group release reaps the warm evaluator with it.
 */
import { statSync } from "node:fs";
import { Cause, Clock, Effect, Schema } from "effect";
import {
  createWarmEvaluator,
  invalidateWatchDependencies,
  retainParsedSources,
} from "../compiler/index.js";
import type { WatchDependencyIndex } from "../compiler/index.js";
import { checkProjectEffect } from "./check.js";
import { devCheckRequestSchema, devCheckSeedMessageSchema } from "./dev-check.schemas.js";
import {
  acceptSeed,
  evaluatedWith,
  seedChanges,
  storableSeed,
  type SeedBaseline,
} from "./dev-check-seed.js";
import type { EvaluatorResponse } from "../compiler/discovery/evaluator-protocol.types.js";
import { projectCapabilitiesLayer } from "../services/project-capabilities.js";
import { installEdgeHandlers } from "../edge-failure.js";
import { recordOf } from "../cli-failure.js";
import { cliTry } from "../cli-errors.js";
import { runCliEffect } from "../cli-runtime.js";
import type { DevCheckResponse } from "./dev-check.types.js";
import { CliTimings } from "../timings/timings.service.js";
import { makeTimingsRecorder } from "../timings/timings-recorder.js";
import { takeWorkerTimingsOrigin } from "../timings/timings-process.js";

installEdgeHandlers();
// Saves usually change one file; every other file keeps its syntax tree and resolutions.
retainParsedSources();
// The origin the CLI passed; taken now, so the evaluator this worker starts does not inherit it.
const timingsOrigin = takeWorkerTimingsOrigin();
const warm = createWarmEvaluator();
let index: WatchDependencyIndex | undefined;
const stamps = new Map<string, string>();
// Set by a seed from a cached check until every seeded module was imported again (design D6).
let baseline: SeedBaseline | undefined;

/**
 * Lists indexed sources whose file changed since the previous check, with descriptor dependents.
 * @param projectRoot - Application root.
 * @param candidates - Modules the coming check evaluates.
 * @returns Project-relative files the warm evaluator must import again.
 */
function invalidatedSources(projectRoot: string, candidates: readonly string[]): readonly string[] {
  if (index === undefined) return [];
  const watched = index;
  const seed = baseline?.projectRoot === projectRoot ? baseline : undefined;

  const changed = [
    ...(seed === undefined ? [] : seedChanges(seed, candidates)),
    ...[...watched.sourceFiles.keys()].filter(
      // A seeded worker has no stamps yet: the seed's hashes decide for its first check.
      (file) => stamps.size > 0 && stamps.get(file) !== stampOf(`${projectRoot}/${file}`),
    ),
  ];

  const dependants = (files: readonly string[]) =>
    invalidateWatchDependencies(watched, files, projectRoot).affectedFiles;
  return evaluatedWith(changed, dependants, seed);
}

/**
 * Records the stamp of every indexed source after a check.
 * @param projectRoot - Application root.
 * @param next - Watch dependency index of the check just finished.
 */
function recordSources(projectRoot: string, next: WatchDependencyIndex): void {
  index = next;
  stamps.clear();
  for (const file of next.sourceFiles.keys()) stamps.set(file, stampOf(`${projectRoot}/${file}`));
}

/**
 * Reads a file's modification stamp.
 * @param file - Absolute path.
 * @returns Modification time and size, or `missing`.
 */
function stampOf(file: string): string {
  try {
    const stats = statSync(file);
    return `${stats.mtimeMs}:${stats.size}`;
  } catch {
    return "missing";
  }
}

/**
 * Answers one check request.
 * @param message - Untrusted IPC request.
 * @returns The response, with failures framed rather than thrown.
 */
const answer = Effect.fn("Dev.checkWorker.answer")(function* (message: object) {
  const request = yield* cliTry("dev.compiler.request", () => {
    if (!Schema.is(devCheckRequestSchema)(message))
      throw new TypeError("Development compiler request is invalid.");
    return message;
  });
  let reimported: readonly string[] = [];
  let evaluated: EvaluatorResponse | undefined;
  const seed = baseline?.projectRoot === request.projectRoot ? baseline.pending : undefined;
  if (baseline !== undefined) baseline.pending = undefined;
  // With --timings the reply carries this check's spans, measured from the invocation's origin.
  const timings = request.timings ? yield* workerRecorder : undefined;
  const result = yield* checkProjectEffect({
    ...request,
    cache: request.cache ?? "off",
    mode: "development",
    typecheck: false,
    evaluate: (options) =>
      Effect.suspend(() => {
        const candidates = options.candidates.map((candidate) =>
          typeof candidate === "string" ? candidate : candidate.fileName,
        );
        return warm.evaluate(options, invalidatedSources(request.projectRoot, candidates), seed);
      }).pipe(
        Effect.map((evaluation) => {
          reimported = evaluation.reimported;
          evaluated = evaluation.response;
          forgetSeeded(request.projectRoot, reimported);
          return evaluation.response;
        }),
      ),
    onWatchIndex: (next) => recordSources(request.projectRoot, next),
    seed: () => storableSeed(evaluated, reimported, index),
  }).pipe(Effect.provideService(CliTimings, timings));
  return {
    id: request.id,
    result,
    reimported,
    ...(timings === undefined ? {} : { timings: timings.spans() }),
  } satisfies DevCheckResponse;
});

/**
 * Takes a seed from a cached check: the watch index and the modules the evaluator would import.
 * @param message - Untrusted IPC message.
 * @returns True when the message was a seed and was answered.
 */
function takeSeed(message: object): boolean {
  if (!Schema.is(devCheckSeedMessageSchema)(message)) return false;
  const accepted = acceptSeed(message.seed);
  index = accepted.index;
  stamps.clear();
  baseline = accepted.baseline;
  process.send?.({ id: message.id, seeded: true });
  return true;
}

/**
 * Drops modules imported again from the seed; with none left, stamps alone decide.
 * @param projectRoot - Application root.
 * @param reimported - Root-relative modules the warm evaluator imported.
 */
function forgetSeeded(projectRoot: string, reimported: readonly string[]): void {
  if (baseline === undefined) return;
  for (const file of reimported) baseline.modules.delete(`${projectRoot}/${file}`);
  if (baseline.modules.size === 0) baseline = undefined;
}

let queue = Promise.resolve();
process.on("message", (message: object) => {
  // One check at a time: the warm evaluator and the source stamps are shared state.
  queue = queue.then(async () => {
    if (takeSeed(message)) return;
    const response = await runCliEffect(
      answer(message).pipe(
        Effect.catchCause((cause) =>
          Effect.succeed<DevCheckResponse>({
            id: idOf(message),
            error: recordOf(Cause.squash(cause)),
          }),
        ),
      ),
      projectCapabilitiesLayer,
    );
    process.send?.(response);
  });
});
process.on("disconnect", () => {
  warm.close();
  process.exit(0);
});

let loaded = false;

/** The recorder of one timed check; the first one also reports the worker's own start. */
const workerRecorder = Effect.gen(function* () {
  const recorder = makeTimingsRecorder({ format: "json", origin: timingsOrigin });
  const now = (yield* Clock.currentTimeMillis) - timingsOrigin;
  if (!loaded) {
    loaded = true;
    // From this process's start to its first check.
    const start = performance.timeOrigin - timingsOrigin;
    recorder.add([{ name: "check.worker.load", start, duration: now - start }], {
      parent: undefined,
      at: now,
    });
  }
  return recorder;
});

/**
 * Reads the correlation ID of a request that failed validation.
 * @param message - IPC message.
 * @returns Its numeric `id`, or -1.
 */
function idOf(message: object): number {
  const id = (message as { readonly id?: number }).id;
  return typeof id === "number" ? id : -1;
}
