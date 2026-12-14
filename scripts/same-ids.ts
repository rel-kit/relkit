/**
 * The same-ID check of name-based-authoring (design D18). `snapshot` reads what `relkit check`
 * wrote to an application's `.relkit/generated` and prints, sorted, everything data, routing or a
 * client is keyed by: stored IDs by kind, route IDs, OpenAPI operations, client names, job names
 * and durable IDs, provider entries, the entry each feature resolves to, channel event keys and
 * schedule IDs. `compare` diffs two snapshots. Unedited mode accepts no difference; migrated mode
 * accepts only an ID of the first row of D1's table (function, constants, prompt, email, PDF)
 * becoming its camelCase spelling. `--accept <file>` also accepts the moves the file lists, old
 * stored ID to new (`same-ids-accept.ts`). Exit codes: 0 same, 1 different, 2 unusable input.
 *
 *   bun scripts/same-ids.ts snapshot <project-dir> > before.json
 *   bun scripts/same-ids.ts compare before.json after.json [--migrated] [--accept moved.json]
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Array, Data, Effect, Schema } from "effect";
import { AcceptedIds, acceptMoves } from "./same-ids-accept.js";
import { buildSnapshot, compareSnapshots } from "./same-ids-snapshot.js";
import { ClientContract, Graph, OpenApi, SameIdSnapshot } from "./same-ids.schemas.js";

/** A file that could not be read or does not have the expected shape; `path` names it. */
export class SameIdReadError extends Data.TaggedError("SameIdReadError")<{
  /** The file that failed. */
  readonly path: string;
  /** What the reader or the decoder reported. */
  readonly cause: Error;
}> {}

/**
 * Reads a JSON file and decodes it.
 * @param path - The file.
 * @param schema - Its expected shape.
 * @returns The decoded value, or `SameIdReadError` naming the file.
 */
const readJson = <S extends Schema.Top>(path: string, schema: S) =>
  Effect.tryPromise({
    try: () => readFile(path, "utf8"),
    catch: (cause) =>
      new SameIdReadError({
        path,
        cause: cause instanceof Error ? cause : new Error(String(cause)),
      }),
  }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(schema))),
    Effect.mapError((cause) =>
      cause instanceof SameIdReadError ? cause : new SameIdReadError({ path, cause }),
    ),
  );

/**
 * Reads the snapshot of one application after `relkit check`.
 * @param project - The application's root directory.
 * @returns The snapshot, or `SameIdReadError` naming the generated file that is missing or malformed.
 */
export const readSnapshot = Effect.fn("SameIds.readSnapshot")(function* (project: string) {
  const generated = join(project, ".relkit/generated");
  const graph = yield* readJson(join(generated, "application.graph.json"), Graph);
  const openapi = yield* readJson(join(generated, "openapi.json"), OpenApi);
  const contract = yield* readJson(join(generated, "client-contract.json"), ClientContract);

  return buildSnapshot({ graph, openapi, contract });
});

/**
 * Compares two snapshot files and prints each difference.
 * @param input - The two paths, whether migrated mode applies and the accepted list, if any.
 * @returns Exit code 0 when they agree, 1 otherwise.
 */
const compareFiles = Effect.fn("SameIds.compareFiles")(function* (input: {
  readonly beforePath: string;
  readonly afterPath: string;
  readonly migrated: boolean;
  readonly acceptPath: string | undefined;
}) {
  const recorded = yield* readJson(input.beforePath, SameIdSnapshot);
  const before =
    input.acceptPath === undefined
      ? recorded
      : acceptMoves(recorded, yield* readJson(input.acceptPath, AcceptedIds));
  const after = yield* readJson(input.afterPath, SameIdSnapshot);
  const problems = compareSnapshots({ before, after, migrated: input.migrated });
  const same = Array.isReadonlyArrayEmpty(problems);
  for (const problem of problems) console.error(problem);
  const verdict = same ? "Same IDs" : `${problems.length} differences`;
  console.log(`${verdict} (${input.migrated ? "migrated" : "unedited"} mode).`);

  return same ? 0 : 1;
});

const USAGE =
  "Usage: bun scripts/same-ids.ts snapshot <project-dir> | compare <before.json> <after.json> [--migrated] [--accept <moved.json>]";

/**
 * Runs one command.
 * @param args - The command-line arguments after the script.
 * @returns The exit code; 2 for a usage error.
 */
const run = Effect.fn("SameIds.run")(function* (args: readonly string[]) {
  const [command, first, second] = args;
  if (command === "snapshot" && first !== undefined) {
    const snapshot = yield* readSnapshot(first);
    console.log(JSON.stringify(snapshot, null, 2));

    return 0;
  } else if (command === "compare" && first !== undefined && second !== undefined) {
    const migrated = args.includes("--migrated");
    const flag = args.indexOf("--accept");
    const acceptPath = flag === -1 ? undefined : args[flag + 1];
    if (flag !== -1 && acceptPath === undefined) {
      console.error(USAGE);
      return 2;
    }
    return yield* compareFiles({ beforePath: first, afterPath: second, migrated, acceptPath });
  } else {
    console.error(USAGE);
    return 2;
  }
});

/**
 * Runs one command line; an unreadable or malformed file is reported with its path and exit 2.
 * @param args - The command-line arguments after the script.
 * @returns The exit code.
 */
export const main = (args: readonly string[]) =>
  run(args).pipe(
    Effect.catchTag("SameIdReadError", (error) =>
      Effect.sync(() => {
        console.error(`Cannot use ${error.path}: ${error.cause.message}`);
        return 2;
      }),
    ),
  );

if (import.meta.main) process.exitCode = await Effect.runPromise(main(process.argv.slice(2)));
