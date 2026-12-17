/**
 * Validation of what `exportService` and `exportService.hook` take (design D1, D6 and D7). Each check
 * is a lazy Effect that fails with `ServiceValidationError` naming the option, so the synchronous
 * authoring adapters throw a `TypeError` with that message; a module that throws while it is evaluated
 * is reported by discovery with the file. Nothing here reads the service's members: requirements are
 * inferred by the compiler, not checked at definition.
 */
import { Effect } from "effect";
import type { DatabaseDialect } from "../database/session.types.js";
import type { StandardSchemaV1 } from "../schema/standard-schema.types.js";
import { isServiceDescriptorEffect } from "./descriptor-guards.js";
import { ServiceValidationError } from "./service-error.js";

/** The drivers a package may name in `database.drivers`. */
const DRIVERS: ReadonlySet<string> = new Set<DatabaseDialect>([
  "sqlite",
  "postgres",
  "mysql",
  "mongo",
]);

/** The brand `exportService.hook` puts on a hook, so a plain object is not taken for one. */
export const EXPORT_HOOK: unique symbol = Symbol.for("relkit.exportHook");

/** The keys `exportService` reads; any other is a mistake worth naming. */
const OPTION_KEYS: ReadonlySet<string> = new Set([
  "description",
  "props",
  "hooks",
  "database",
  "dev",
]);

/**
 * Fails with a message naming the option.
 * @param message - What is wrong and what to write instead.
 * @returns A failed Effect.
 */
function invalid(message: string): Effect.Effect<never, ServiceValidationError> {
  return Effect.fail(new ServiceValidationError({ message }));
}

/**
 * Whether a value is a plain record, not an array or null.
 * @param value - Candidate value.
 * @returns True for an object that is not an array.
 */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Whether a value implements Standard Schema.
 * @param value - Candidate schema.
 * @returns True when it has a `~standard` object with a `validate` function.
 */
export function isStandardSchema(value: unknown): value is StandardSchemaV1 {
  if ((typeof value !== "object" && typeof value !== "function") || value === null) return false;
  const standard = (value as { readonly "~standard"?: unknown })["~standard"];
  return isRecord(standard) && typeof standard["validate"] === "function";
}

/**
 * Checks the options of `exportService.hook`.
 * @param options - What the author passed.
 * @returns An Effect that succeeds with nothing, or fails naming the wrong field.
 */
export const validateHookOptionsEffect = Effect.fn("Services.validateExportHook")(function* (
  options: unknown,
) {
  if (!isRecord(options)) return yield* invalid("exportService.hook takes an options object.");
  const { description, input, output } = options;
  if (typeof description !== "string" || description.trim() === "")
    return yield* invalid("exportService.hook needs a description: say what the hook returns.");
  if (!isStandardSchema(input))
    return yield* invalid("exportService.hook needs an input schema, such as s.object({ … }).");
  if (!isStandardSchema(output))
    return yield* invalid("exportService.hook needs an output schema, such as s.object({ … }).");
  if (options["default"] !== undefined && typeof options["default"] !== "function")
    return yield* invalid("The default of exportService.hook must be a function of its input.");
});

/**
 * Checks the service and options of `exportService`.
 * @param service - The wrapped service.
 * @param options - Props, hooks, metadata, drivers and development values.
 * @returns An Effect that succeeds with nothing, or fails naming the wrong option.
 */
export const validateExportOptionsEffect = Effect.fn("Services.validateExport")(function* (
  service: unknown,
  options: unknown,
) {
  if (!(yield* isServiceDescriptorEffect(service)))
    return yield* invalid(
      "exportService takes the service of its folder: import it from ./service.",
    );
  if (!isRecord(options)) return yield* invalid("The options of exportService must be an object.");
  const unknownKey = Object.keys(options).find((key) => !OPTION_KEYS.has(key));
  if (unknownKey !== undefined)
    return yield* invalid(
      `exportService does not take "${unknownKey}": its options are description, props, hooks, database and dev.`,
    );
  const { description, props } = options;
  if (description !== undefined && typeof description !== "string")
    return yield* invalid("The description of exportService must be a string.");
  if (props !== undefined && !isStandardSchema(props))
    return yield* invalid("The props of exportService must be a schema, such as s.object({ … }).");
  yield* validateHooks(options["hooks"]);
  yield* validateDatabase(options["database"]);
  yield* validateDev(options["dev"], options["hooks"]);
});

/** Checks that every hook was made by `exportService.hook`. */
const validateHooks = Effect.fn("Services.validateExportHooks")(function* (hooks: unknown) {
  if (hooks === undefined) return;
  if (!isRecord(hooks))
    return yield* invalid("The hooks of exportService must be an object of exportService.hook(…).");
  for (const [name, hook] of Object.entries(hooks))
    if (!isRecord(hook) || (hook as { readonly [EXPORT_HOOK]?: true })[EXPORT_HOOK] !== true)
      return yield* invalid(`The hook "${name}" must be declared with exportService.hook({ … }).`);
});

/** Checks that `database.drivers` lists known drivers. */
const validateDatabase = Effect.fn("Services.validateExportDatabase")(function* (
  database: unknown,
) {
  if (database === undefined) return;
  if (!isRecord(database))
    return yield* invalid("The database option of exportService must be an object.");
  const drivers = database["drivers"];
  if (drivers === undefined) return;
  if (!Array.isArray(drivers) || drivers.length === 0)
    return yield* invalid("database.drivers must list at least one driver.");
  const wrong = drivers.find((driver) => typeof driver !== "string" || !DRIVERS.has(driver));
  if (wrong !== undefined)
    return yield* invalid(
      `database.drivers lists ${JSON.stringify(wrong)}; the drivers are sqlite, postgres, mysql and mongo.`,
    );
});

/** Checks that development values name declared hooks and are functions. */
const validateDev = Effect.fn("Services.validateExportDev")(function* (
  dev: unknown,
  hooks: unknown,
) {
  if (dev === undefined) return;
  if (!isRecord(dev)) return yield* invalid("The dev option of exportService must be an object.");
  if (dev["props"] !== undefined && !isRecord(dev["props"]))
    return yield* invalid("dev.props must be an object of prop values.");
  const implementations = dev["hooks"];
  if (implementations === undefined) return;
  if (!isRecord(implementations))
    return yield* invalid("dev.hooks must be an object of functions.");
  const declared = isRecord(hooks) ? hooks : {};
  for (const [name, implementation] of Object.entries(implementations)) {
    if (!Object.hasOwn(declared, name))
      return yield* invalid(`dev.hooks has "${name}", which is not a hook of this export.`);
    if (typeof implementation !== "function")
      return yield* invalid(`dev.hooks.${name} must be a function of the hook's input.`);
  }
});
