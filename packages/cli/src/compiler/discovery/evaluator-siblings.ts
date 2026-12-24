/**
 * The siblings of the imports the evaluator snapshots (design D18, Labs). An import whose export
 * calls a sibling export needs the folder that imports that sibling before its members are made,
 * and candidates are evaluated one at a time. So when a module's import has siblings, the evaluator
 * loads the application's other `service.ts` files that mount an import, as the next
 * candidates would load them, and binds this module's imports against all of them. Only this
 * module's imports are bound, so a sibling error of another folder is reported by that folder's own
 * candidate. A module whose imports have no sibling loads nothing more.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Data, Effect, Option } from "effect";
import {
  bindImportSiblings,
  exportContractOf,
  importStateOf,
  type ImportSiblingBinding,
} from "relkit/services";
import { candidateUrl } from "./evaluator-child-framing.js";
import type { EvaluatorCandidate, EvaluatorRequest } from "./evaluator-protocol.types.js";
import { namesMountingCall } from "../mounting-calls.js";
import { isServiceFile, serviceImportsOf, type ServiceImports } from "./service-imports.js";

/** The siblings of a module's import could not be bound, as `bindImportSiblings` reported. */
export class ImportSiblingsError extends Data.TaggedError("ImportSiblingsError")<{
  /** The error `bindImportSiblings` threw, such as `ImportSiblingMissingError`. */
  readonly cause: unknown;
}> {}

/**
 * Binds the siblings of a module's imports, when any has one.
 * @param module - The module being snapshotted.
 * @param own - Its service name and the exports that hold an import.
 * @param candidate - Its candidate.
 * @param request - The evaluation, which lists every candidate.
 * @returns An Effect that fails with `ImportSiblingsError`; another `service.ts` that cannot be
 *   loaded is left out, since its own candidate reports why.
 */
export const bindEvaluatedSiblingsEffect = Effect.fn("Discovery.importSiblings")(function* (
  module: Readonly<Record<string, unknown>>,
  own: ServiceImports,
  candidate: EvaluatorCandidate,
  request: EvaluatorRequest,
) {
  const targets = own.containers.map((container) => module[container] as object);
  const needed = targets.some((value) => {
    const state = importStateOf(value);
    return (state === undefined ? [] : (exportContractOf(state.exported)?.siblings ?? [])).length;
  });
  if (!needed) return;
  const imports: ImportSiblingBinding[] = targets.map((descriptor) => ({
    descriptor,
    service: own.service,
  }));
  for (const other of request.candidates) {
    if (other.file === candidate.file || !isServiceFile(other.file)) continue;
    const loaded = yield* loadImporting(resolve(request.projectRoot, other.file), request);
    if (Option.isNone(loaded)) continue;
    const found = yield* Effect.option(
      Effect.try({
        try: () => serviceImportsOf(loaded.value, other.file),
        catch: (cause) => new ImportSiblingsError({ cause }),
      }),
    );
    if (Option.isSome(found))
      for (const container of found.value.containers)
        imports.push({
          descriptor: loaded.value[container] as object,
          service: found.value.service,
        });
  }
  yield* Effect.try({
    try: () => bindImportSiblings({ imports, targets }),
    catch: (cause) => new ImportSiblingsError({ cause }),
  });
});

/**
 * A `service.ts` that names a mounting call, loaded as its own candidate would be.
 * @param path - The module's absolute path.
 * @param request - The evaluation, whose generation the module URL carries.
 * @returns The module's namespace; none when it cannot be read or loaded, or names no import.
 */
const loadImporting = Effect.fn("Discovery.loadImporting")(function* (
  path: string,
  request: EvaluatorRequest,
) {
  const text = yield* Effect.option(
    Effect.try({
      try: () => readFileSync(path, "utf8"),
      catch: (cause) => new ImportSiblingsError({ cause }),
    }),
  );
  if (Option.isNone(text) || !namesMountingCall(text.value)) return Option.none();
  return yield* Effect.option(
    Effect.tryPromise({
      try: () =>
        import(candidateUrl(path, request.generationId)) as Promise<Record<string, unknown>>,
      catch: (cause) => new ImportSiblingsError({ cause }),
    }),
  );
});
