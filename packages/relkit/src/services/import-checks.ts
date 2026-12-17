/**
 * The checks an import passes when its `service.ts` loads (design D6, D7, D12, D18 and D19, Labs). `relkit
 * check` evaluates `service.ts` and the server loads it at startup, so both stop at the same coded
 * error before any handler runs. The checks resolve what the import keeps: its props with defaults
 * applied, its variables with their sources, and its access rules.
 */
import { Effect } from "effect";
import type { AccessRule } from "../contracts/access.types.js";
import { isBindingValueRef } from "../provider/binding-values.js";
import { SchemaValidatorLive, validateSyncEffect } from "../schema/standard-schema-effect.js";
import type { StandardFailure } from "../schema/standard-schema.types.js";
import { exportContractOf } from "./export-contract.js";
import type { ExportedServiceAny, ExportHookAny } from "./export-service.types.js";
import {
  ImportHookMissingError,
  ImportOptionInvalidError,
  ImportPropsAsyncError,
  ImportPropsInvalidError,
} from "./import-errors.js";
import type { ImportState, ImportVariable } from "./import-state.types.js";

/** What the checks resolve for an import. */
type Checked = Pick<ImportState, "packageName" | "props" | "variables" | "access">;

/**
 * Checks an import's options against its export and resolves what the import keeps.
 * @param exported - The export.
 * @param options - The options given to `importService`.
 * @returns An Effect of the resolved props, variables and access rules. It fails with
 *   `ImportPropsInvalidError` or `ImportPropsAsyncError` for props, `ImportHookMissingError` for a
 *   required hook, and `ImportOptionInvalidError` for an option that names something the export lacks,
 *   such as a sibling in `services` it does not call;
 *   a broken props validator keeps its own schema error.
 * @experimental
 */
export const checkImportEffect = Effect.fn("Services.checkImport")(function* (
  exported: ExportedServiceAny,
  options: Readonly<Record<string, unknown>>,
) {
  const contract = exportContractOf(exported);
  const packageName = contract?.package.name ?? exported.service.id;
  const invalid = (option: string, detail: string) =>
    new ImportOptionInvalidError({ packageName, option, detail });

  const props = yield* importPropsEffect(exported, options["props"], packageName);

  const hooks = recordOption(options["hooks"]);
  const declared = exported.hooks as Readonly<Record<string, ExportHookAny>>;
  for (const [word, given] of Object.entries(hooks)) {
    if (!Object.hasOwn(declared, word))
      return yield* invalid(`hooks.${word}`, "names no hook of the export");
    if (typeof (given as { readonly handler?: unknown } | undefined)?.handler !== "function")
      return yield* invalid(`hooks.${word}`, "needs a handler function");
  }
  for (const [word, hook] of Object.entries(declared))
    if (hook.default === undefined && !Object.hasOwn(hooks, word))
      return yield* new ImportHookMissingError({ packageName, hook: word });

  const renames = recordOption(options["env"]);
  const variables: ImportVariable[] = [];
  for (const variable of contract?.env ?? []) {
    const rename = renames[variable.name];
    if (rename !== undefined && !isBindingValueRef(rename))
      return yield* invalid(`env.${variable.name}`, `needs envVar.<kind>("<NAME>")`);
    variables.push({
      name: variable.name,
      source: rename?.name ?? variable.name,
      required: variable.required,
    });
  }
  const unknownVariable = Object.keys(renames).find(
    (name) => !variables.some((variable) => variable.name === name),
  );
  if (unknownVariable !== undefined)
    return yield* invalid(`env.${unknownVariable}`, "names no variable of the export");

  const access = recordOption(options["access"]) as Readonly<
    Record<string, AccessRule<never, unknown>>
  >;
  const words = publicWords(exported);
  const unknownWord = Object.keys(access).find((word) => !words.has(word));
  if (unknownWord !== undefined)
    return yield* invalid(`access.${unknownWord}`, "names no public function of the export");

  const siblings = new Set(contract?.siblings ?? []);
  for (const [sibling, folder] of Object.entries(recordOption(options["services"]))) {
    if (!siblings.has(sibling))
      return yield* invalid(`services.${sibling}`, "names no sibling the export calls");
    if (typeof folder !== "string")
      return yield* invalid(`services.${sibling}`, "needs the name of a service folder");
  }

  return { packageName, props, variables, access } satisfies Checked;
});

/**
 * Validates an importer's props synchronously, with the export's defaults applied.
 * @param exported - The export.
 * @param given - The props as given; absent reads as `{}`.
 * @param packageName - The name the error shows.
 * @returns An Effect of the frozen props; it fails with `ImportPropsInvalidError`, naming each
 *   rejected prop's path, or `ImportPropsAsyncError` for an asynchronous schema.
 * @experimental
 */
export function importPropsEffect(
  exported: ExportedServiceAny,
  given: unknown,
  packageName: string,
) {
  const schema = exported.props;
  if (schema === undefined)
    return Effect.succeed(Object.freeze({}) as Readonly<Record<string, unknown>>);
  return validateSyncEffect(schema, given ?? {}).pipe(
    Effect.map((value) => Object.freeze(value as Readonly<Record<string, unknown>>)),
    Effect.catchTags({
      SchemaIssuesError: (error) =>
        Effect.fail(new ImportPropsInvalidError({ packageName, paths: pathsOf(error.issues) })),
      SchemaAsyncError: () => Effect.fail(new ImportPropsAsyncError({ packageName })),
    }),
    Effect.provide(SchemaValidatorLive),
  );
}

/** The dotted path of each issue; the whole value as `(props)`. */
function pathsOf(issues: StandardFailure["issues"]): readonly string[] {
  return issues.map((issue) =>
    issue.path === undefined || issue.path.length === 0
      ? "(props)"
      : issue.path.map(keyOf).join("."),
  );
}

/** One step of an issue's path: a segment object gives its key. */
function keyOf(part: PropertyKey | { readonly key: PropertyKey }): string {
  if (typeof part === "object") return String(part.key);
  return String(part);
}

/** An option that is a record; absent reads as empty. */
function recordOption(value: unknown): Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : {};
}

/** The words of the export's public functions. */
function publicWords(exported: ExportedServiceAny): ReadonlySet<string> {
  const functions = (exported.service as unknown as { readonly functions?: unknown }).functions;
  return new Set(
    Array.isArray(functions)
      ? functions.map((name) => String(name).slice(String(name).indexOf(".") + 1))
      : [],
  );
}
