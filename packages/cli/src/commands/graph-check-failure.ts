/**
 * Explains a missing graph from the diagnostics the last `relkit check` wrote next to it: check
 * writes the graph only when it passes, so "run relkit check" alone cannot help after a failure.
 */
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import { recordOf } from "../cli-failure.js";
import { cliTry, isMissingFile, type CliAdapterError } from "../cli-errors.js";
import { GENERATED_ARTIFACT_FILES } from "../compiler/index.js";

/** Fields of a written diagnostic that name the error; the others stay in the file. */
const WrittenDiagnostics = Schema.Array(
  Schema.Struct({
    code: Schema.String,
    severity: Schema.Literals(["error", "warning", "info"]),
    message: Schema.String,
    file: Schema.optionalKey(Schema.String),
    line: Schema.optionalKey(Schema.Number),
    column: Schema.optionalKey(Schema.Number),
    suggestion: Schema.optionalKey(Schema.String),
  }),
);

const readDiagnostics = Schema.decodeUnknownSync(WrittenDiagnostics);

/**
 * Reads the errors of the last check in a generated directory.
 * @param files - Filesystem capability; only `readText` is used.
 * @param directory - Directory that should hold the graph.
 * @returns One record per error; none without a diagnostics file or an error in it. A file that
 *   cannot be read is itself the record. Never fails.
 * @example
 * ```ts
 * const causes = yield* lastCheckFailure(files, "/app/.relkit/generated");
 * ```
 */
export const lastCheckFailure = Effect.fn("GraphFiles.lastCheckFailure")(function* (
  files: { readonly readText: (path: string) => Effect.Effect<string, CliAdapterError> },
  directory: string,
) {
  const path = join(directory, GENERATED_ARTIFACT_FILES.diagnostics);

  return yield* files.readText(path).pipe(
    Effect.flatMap((text) =>
      cliTry("graph.diagnostics", () => readDiagnostics(JSON.parse(text)).flatMap(errorRecord)),
    ),
    Effect.catch((error) =>
      Effect.succeed(isMissingFile(error) ? [] : [recordOf(error, "RELKIT_GRAPH_FAILED")]),
    ),
  );
});

function errorRecord({
  file,
  line,
  column,
  ...diagnostic
}: Schema.Schema.Type<typeof WrittenDiagnostics>[number]): readonly Failure[] {
  if (diagnostic.severity !== "error") {
    return [];
  }

  const position = {
    ...(line === undefined ? {} : { line }),
    ...(column === undefined ? {} : { column }),
  };

  return [
    createFailure({
      ...diagnostic,
      ...(file === undefined ? {} : { where: { file, ...position } }),
    }),
  ];
}
