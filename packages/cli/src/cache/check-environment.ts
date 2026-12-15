/**
 * The environment a check read (design D3, item 7). The configuration module is imported in the
 * checking process with every variable of that process; while it loads, `process.env` is a
 * recording view that notes each name read, an unset one included, and notes an enumeration of
 * the names as {@link ENVIRONMENT_KEYS}. `Bun.env` and `import.meta.env` cannot be replaced, so
 * a configuration whose import closure names either is keyed on the whole environment
 * ({@link WHOLE_ENVIRONMENT}, set by the input scan). The evaluator child sees only the variables
 * of the evaluator's allowlist, so those names stand for what it can read. A module that kept a
 * reference to `process.env` from before the load is not seen; `--no-cache` is the way out. The
 * cache stores the names and one unsalted SHA-256 digest over names and hashed values; a value
 * itself is never stored.
 */
import { Array, Context, Effect, Option, Order } from "effect";
import { CHECK_STAGE_VARIABLE } from "../check-stages.types.js";
import { TIMINGS_ORIGIN_VARIABLE } from "../timings/timings-process.js";
import { sha256, sha256Lines } from "./cache-hash.js";

/** Recorded when the names of the environment were enumerated: the set of names is an input. */
export const ENVIRONMENT_KEYS = "*keys";

/** Recorded when the environment was read in a way no view sees: every variable is an input. */
export const WHOLE_ENVIRONMENT = "*all";

/**
 * Variables a RelKit process or Node's `fork` adds for one child: the timings origin, the check
 * stage and the IPC channel. They differ between the process that stores and the one that looks
 * up, so the whole-environment and set-of-names entries leave them out.
 */
const PROCESS_VARIABLES: ReadonlySet<string> = new Set([
  TIMINGS_ORIGIN_VARIABLE,
  CHECK_STAGE_VARIABLE,
  "NODE_CHANNEL_FD",
  "NODE_CHANNEL_SERIALIZATION_MODE",
]);

/** Names read during this check's configuration load; undefined when nothing records them. */
export const CheckEnvironmentReads = Context.Reference<Set<string> | undefined>(
  "relkit/cli/CheckEnvironmentReads",
  { defaultValue: () => undefined },
);

/** The recordings in progress in this process and the environment to put back after the last. */
const recording: {
  readonly sets: Set<Set<string>>;
  maybeOriginal: Option.Option<NodeJS.ProcessEnv>;
} = { sets: new Set(), maybeOriginal: Option.none() };

/**
 * Runs an effect with `process.env` replaced by a view that records the names read.
 * @typeParam A - Success value.
 * @typeParam E - Typed failure.
 * @typeParam R - Required services.
 * @param effect - The configuration load.
 * @returns The same effect; with a recorder in context, the names it read are added to it.
 *   Overlapping recordings share one view, which every recorder sees, and the original
 *   environment is back in place when the last one ends, on success, failure or interruption.
 */
export function recordEnvironmentReads<A, E, R>(
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> {
  return Effect.gen(function* () {
    const reads = yield* CheckEnvironmentReads;
    if (reads === undefined) return yield* effect;
    return yield* Effect.acquireUseRelease(
      Effect.sync(() => begin(reads)),
      () => effect,
      () => Effect.sync(() => end(reads)),
    );
  });
}

/**
 * Adds a recorder, installing the view for the first one.
 * @param reads - Set the view adds names to.
 */
function begin(reads: Set<string>): void {
  recording.sets.add(reads);
  if (Option.isSome(recording.maybeOriginal)) return;
  const original = process.env;
  recording.maybeOriginal = Option.some(original);
  const note = (name: string | symbol) => {
    if (typeof name === "string") for (const set of recording.sets) set.add(name);
  };
  process.env = new Proxy(original, {
    get: (target, name) => {
      note(name);
      return Reflect.get(target, name);
    },
    has: (target, name) => {
      note(name);
      return Reflect.has(target, name);
    },
    getOwnPropertyDescriptor: (target, name) => {
      note(name);
      return Reflect.getOwnPropertyDescriptor(target, name);
    },
    ownKeys: (target) => {
      note(ENVIRONMENT_KEYS);
      return Reflect.ownKeys(target);
    },
  });
}

/**
 * Removes a recorder, putting the original environment back after the last one.
 * @param reads - The recorder's set.
 */
function end(reads: Set<string>): void {
  recording.sets.delete(reads);
  if (recording.sets.size > 0 || Option.isNone(recording.maybeOriginal)) return;
  process.env = recording.maybeOriginal.value;
  recording.maybeOriginal = Option.none();
}

/**
 * Digests the current values of the named variables.
 * @param names - Variable names, in any order, and the markers above.
 * @param environment - Environment to read; the process's by default.
 * @returns A digest over each name and the hash of its value, or a mark for an unset one; the
 *   markers add the set of names, or every name and value hash.
 */
export function environmentDigest(
  names: readonly string[],
  environment: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const present = Array.sort(
    Object.keys(environment).filter((name) => !PROCESS_VARIABLES.has(name)),
    Order.String,
  );
  const expanded = names.includes(WHOLE_ENVIRONMENT) ? [...names, ...present] : names;
  const lines = Array.sort(Array.dedupe(expanded), Order.String).map((name) => {
    if (name === ENVIRONMENT_KEYS) return `${name} ${sha256(present.join("\n"))}`;
    if (name === WHOLE_ENVIRONMENT) return name;
    const value = environment[name];
    return value === undefined ? `${name} unset` : `${name}=${sha256(value)}`;
  });
  return sha256Lines(lines);
}
