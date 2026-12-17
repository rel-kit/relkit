/**
 * The hooks of an import (design D7, Labs). Each hook of the export becomes a private function of the
 * import's service, `<folder>.<word>`, so the engine runs it as a nested invocation of the package
 * function that calls it: with its own span, the application's clients for the dependencies the
 * implementation declares, and the hook's schemas as its input and output. The implementation's
 * handler receives `next`, which runs the default, only when the hook has one; without an
 * implementation the function runs the default.
 */
import { Data, Effect } from "effect";
import { defineFunction } from "../functions/define-function.js";
import { SchemaValidatorLive, validateEffect } from "../schema/standard-schema-effect.js";
import type { ExportHookAny } from "./export-service.types.js";
import { byCodeUnit } from "./import-instance.js";
import type { ImportedMember, ImportState } from "./import-state.types.js";

/** An implementation as the importer writes it; the load-time checks made `handler` a function. */
interface Implementation {
  readonly dependencies?: unknown;
  readonly handler: (
    input: unknown,
    relkit: unknown,
    next?: (input: unknown) => unknown,
  ) => unknown;
}

/**
 * The hook functions of an import, one per hook of its export.
 * @param state - The import.
 * @param name - The application's service name.
 * @param packageService - The package's service name.
 * @returns Each hook as a member keyed `"hook:<word>"`, named `<service>.<word>`.
 * @experimental
 */
export function hookMembers(
  state: ImportState,
  name: string,
  packageService: string,
): readonly ImportedMember[] {
  const given = (state.options["hooks"] ?? {}) as Readonly<Record<string, Implementation>>;
  return Object.entries(state.exported.hooks as Readonly<Record<string, ExportHookAny>>)
    .sort(([a], [b]) => byCodeUnit(a, b))
    .map(([word, hook]) => {
      const implementation = given[word];
      return {
        key: `hook:${word}`,
        kind: "function",
        packageName: `${packageService}.${word}`,
        name: `${name}.${word}`,
        descriptor: defineFunction({
          id: `${name}.${word}`,
          input: hook.input,
          output: hook.output,
          ...(implementation?.dependencies === undefined
            ? {}
            : { dependencies: implementation.dependencies as never }),
          handler: handlerOf(hook, implementation),
        } as never),
      };
    });
}

/** The function's handler: the implementation with `next` where the hook has a default, else the default. */
function handlerOf(
  hook: ExportHookAny,
  implementation: Implementation | undefined,
): (input: unknown, relkit: unknown) => unknown {
  const fallback = hook.default;
  if (implementation === undefined)
    // The load-time checks require an implementation of every hook without a default.
    return (input) => fallback?.(input as never);
  if (fallback === undefined) return (input, relkit) => implementation.handler(input, relkit);
  // `next` rejects with what the default threw, as calling the default itself would.
  const next = (input: unknown) =>
    Effect.runPromise(
      runDefault(hook, fallback, input).pipe(
        Effect.catchTag("ImportHookDefaultError", (failure) => Effect.fail(failure.cause)),
      ),
    );
  return (input, relkit) => implementation.handler(input, relkit, next);
}

/** Runs a default with validated input and output; a rejected value keeps its schema error. */
const runDefault = Effect.fn("Services.importHookDefault")(function* (
  hook: ExportHookAny,
  fallback: NonNullable<ExportHookAny["default"]>,
  input: unknown,
) {
  const value = yield* validateEffect(hook.input, input);
  const output = yield* Effect.tryPromise({
    try: async () => fallback(value as never),
    catch: (cause) => new ImportHookDefaultError({ cause }),
  });
  return yield* validateEffect(hook.output, output);
}, Effect.provide(SchemaValidatorLive));

/** A hook's default that threw or rejected. */
class ImportHookDefaultError extends Data.TaggedError("ImportHookDefaultError")<{
  readonly cause: unknown;
}> {}
