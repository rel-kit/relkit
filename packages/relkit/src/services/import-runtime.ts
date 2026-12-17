/**
 * An imported service at run time (design D6, D7 and D9, Labs): `context.props` holds the importer's
 * props, validated against the export's schema with defaults applied, and `context.hooks` calls the
 * importer's implementation, else the hook's default. Every hook call validates its input and output
 * against the hook's schemas, and an implementation of a hook with a default receives `next`, which
 * runs the default. A props value the schema rejects fails with `RELKIT_SERVICE_IMPORT_PROPS_INVALID`;
 * a required hook without an implementation with `RELKIT_SERVICE_IMPORT_HOOK_MISSING`.
 */
import { Cause, Data, Effect, Exit } from "effect";
import { unexpectedDefect } from "../invocation/failure-factories.js";
import type { UnexpectedDefect } from "../invocation/failure.types.js";
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import { SchemaValidatorLive, validateEffect } from "../schema/standard-schema-effect.js";
import type { StandardSchemaV1 } from "../schema/standard-schema.types.js";
import { exportContractOf } from "./export-contract.js";
import { resolveExportPropsEffect } from "./export-props.js";
import type { ExportHookAny } from "./export-service.types.js";
import type { ImportRecord } from "./import-records.js";

/**
 * A value an import is given, or misses, that its export requires, or an export this application
 * cannot import.
 * @experimental
 */
export class ImportValueError extends Data.TaggedError("ImportValueError")<{
  /** What is wrong, as a catalog code. */
  readonly code:
    | "RELKIT_SERVICE_IMPORT_PROPS_INVALID"
    | "RELKIT_SERVICE_IMPORT_HOOK_MISSING"
    | "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION"
    | "RELKIT_SERVICE_IMPORT_RUNTIME_COPY";
  /** What is wrong, naming the import, the package and the value. */
  readonly detail: string;
}> {
  override get message(): string {
    return `${this.code}: ${this.detail}`;
  }
}

const props = sharedAcrossCopies(
  "imported-service-props@1",
  () => new WeakMap<ImportRecord, Exit.Exit<Readonly<Record<string, unknown>>, unknown>>(),
);

/**
 * Validates an import's props against its export's schema, applying defaults.
 * @param record - The import.
 * @returns An Effect of the frozen props, or `ImportValueError` naming each rejected prop.
 * @experimental
 */
export const importPropsEffect = Effect.fn("Services.importProps")(function* (
  record: ImportRecord,
) {
  const given = record.options["props"] as Readonly<Record<string, unknown>> | undefined;
  return yield* resolveExportPropsEffect(record.exported, given).pipe(
    Effect.catchTag("ExportPropsInvalidError", (error) =>
      Effect.fail(
        new ImportValueError({
          code: "RELKIT_SERVICE_IMPORT_PROPS_INVALID",
          detail: `${describe(record)} has invalid props: ${error.message.replace(/^.* are invalid at /u, "")} Fix props in the service.ts of ${record.name}.`,
        }),
      ),
    ),
    Effect.provide(SchemaValidatorLive),
  );
});

/**
 * The props of an import, validated once and shared.
 * @param record - The import.
 * @returns The frozen props.
 * @throws UnexpectedDefect with code `RELKIT_SERVICE_IMPORT_PROPS_INVALID` for a rejected value.
 * @experimental
 */
export function importProps(record: ImportRecord): Readonly<Record<string, unknown>> {
  let exit = props.get(record);
  if (exit === undefined) {
    exit = Effect.runSyncExit(importPropsEffect(record));
    props.set(record, exit);
  }
  if (Exit.isSuccess(exit)) return exit.value;
  throw defect(Cause.squash(exit.cause));
}

/**
 * The function `context.hooks.<service>.<word>` calls inside an import.
 * @param record - The import.
 * @param word - The hook's word.
 * @param replacement - A test's replacement, given through `clients`.
 * @returns The callable; it validates input and output and names the hook when either fails.
 * @experimental
 */
export function importHookClient(
  record: ImportRecord,
  word: string,
  replacement: unknown,
): (input: unknown) => Promise<unknown> {
  const name = `${record.name}.${word}`;
  return async (input) => {
    if (typeof replacement === "function") return replacement(input) as unknown;
    const hook = record.exported.hooks[word] as ExportHookAny | undefined;
    const given = (record.options["hooks"] as Readonly<Record<string, unknown>> | undefined)?.[
      word
    ];
    const handler = (given as { readonly handler?: unknown } | undefined)?.handler;
    if (hook === undefined || (typeof handler !== "function" && hook.default === undefined))
      throw defect(
        new ImportValueError({
          code: "RELKIT_SERVICE_IMPORT_HOOK_MISSING",
          detail: `${describe(record)} requires the hook ${word}. Add hooks.${word} to the service.ts of ${record.name}.`,
        }),
      );
    const run = async (value: unknown) => hook.default!(value as never);
    const next =
      hook.default === undefined
        ? undefined
        : async (value: unknown) =>
            checked(
              name,
              "output",
              hook.output,
              await run(await checked(name, "input", hook.input, value)),
            );
    const value = await checked(name, "input", hook.input, input);
    const result =
      typeof handler === "function"
        ? await (handler as (...args: unknown[]) => unknown)(value, undefined, next)
        : await run(value);
    return checked(name, "output", hook.output, result);
  };
}

/** The import and its package, as messages name them. */
function describe(record: ImportRecord): string {
  const contract = exportContractOf(record.exported);
  return contract === undefined
    ? record.name
    : `${record.name} (${contract.package.name} ${contract.package.version})`;
}

/** Validates a hook value; a failure names the hook and the side that failed. */
async function checked(
  name: string,
  side: "input" | "output",
  schema: StandardSchemaV1,
  value: unknown,
): Promise<unknown> {
  try {
    return await Effect.runPromise(
      Effect.provide(validateEffect(schema, value), SchemaValidatorLive),
    );
  } catch (cause) {
    throw new TypeError(`The hook ${name} got an ${side} its schema rejects.`, { cause });
  }
}

/** The failure a handler sees: a defect that keeps the public code and message. */
function defect(cause: unknown): UnexpectedDefect | unknown {
  return cause instanceof ImportValueError
    ? unexpectedDefect(cause, { code: cause.code, message: cause.message })
    : cause;
}
