/**
 * Runs an exported service in its own project (design D6 and D7, Labs). `exportService` records each
 * export here as its module is evaluated, and the generated manifest imports every `export.ts`, so
 * the engine can give the service's handlers `context.props` (the `dev` props, validated with
 * defaults) and `context.hooks` (a test's replacement, else the `dev` implementation, else the hook's
 * `default`). A required prop or hook with no development value fails when it is used, with
 * `RELKIT_SERVICE_EXPORT_DEV_VALUE`. An importing application's own values come in a later phase and
 * take the place of these.
 */
import { Cause, Data, Effect, Exit } from "effect";
import { codedFailure, type Failure } from "../diagnostics/failure/index.js";
import { nameOfStoredId } from "../contracts/names.js";
import { unexpectedDefect } from "../invocation/failure-factories.js";
import type { UnexpectedDefect } from "../invocation/failure.types.js";
import { getDescriptorIdentity, isUnboundIdentityValue } from "../invocation/identity-resolve.js";
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import { SchemaValidatorLive, validateEffect } from "../schema/standard-schema-effect.js";
import type { StandardSchemaV1 } from "../schema/standard-schema.types.js";
import { resolveExportPropsEffect } from "./export-props.js";
import type { ExportedServiceAny, ExportHookAny } from "./export-service.types.js";
import { testPropsOf, validatedTestProps } from "./service-test-values.js";

/**
 * A required prop or hook of an exported service has no value in its own project.
 * @experimental
 */
export class ExportDevValueError extends Data.TaggedError("ExportDevValueError")<{
  /** Name of the exported service. */
  readonly service: string;
  /** What is missing: `props`, or the hook's name. */
  readonly missing: string;
  /** Why, in words. */
  readonly detail: string;
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_EXPORT_DEV_VALUE";
  override get message(): string {
    return `${this.service} has no development value for ${this.missing}: ${this.detail}.`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    const text = `Add it under dev in the export.ts of ${this.service}.`;

    return codedFailure({ code: this.code, message: this.message, fix: { text } });
  }
}

// Shared so an export recorded by one package copy is found by the engine of another. An export is
// recorded before the manifest binds its service's name, so it waits in `pending` until a lookup
// finds the name bound, and then replaces any earlier export of that name.
const pending = sharedAcrossCopies(
  "exported-services-pending@1",
  () => new Set<ExportedServiceAny>(),
);
const byName = sharedAcrossCopies(
  "exported-services@1",
  () => new Map<string, ExportedServiceAny>(),
);
const resolved = sharedAcrossCopies(
  "exported-service-props@1",
  () => new WeakMap<ExportedServiceAny, Exit.Exit<Readonly<Record<string, unknown>>, unknown>>(),
);

/**
 * Records an exported service. A later export of a service bound to the same name wins, as when
 * `relkit dev` evaluates a changed `export.ts` again.
 * @param exported - The value `exportService` made.
 * @experimental
 */
export function recordExportedService(exported: ExportedServiceAny): void {
  pending.add(exported);
}

/**
 * The export recorded for the service a name or stored ID belongs to.
 * @param name - A name such as `paymentGateway.charge`; only the service part is read.
 * @returns The export, when its service has one in this process.
 * @experimental
 */
export function exportedServiceOf(name: string): ExportedServiceAny | undefined {
  for (const exported of pending) {
    const id = getDescriptorIdentity(exported.service);
    if (isUnboundIdentityValue(id)) continue;
    pending.delete(exported);
    byName.set(nameOfStoredId(id), exported);
  }
  return byName.get(name.split(".")[0] ?? "");
}

/**
 * The `dev` props of an export, validated with defaults once and shared.
 * @param exported - The export.
 * @returns The frozen props.
 * @throws UnexpectedDefect with code `RELKIT_SERVICE_EXPORT_DEV_VALUE` when the `dev` props do not
 * satisfy the schema, or the schema is asynchronous.
 * @experimental
 */
export function exportDevProps(exported: ExportedServiceAny): Readonly<Record<string, unknown>> {
  let exit = resolved.get(exported);
  if (exit === undefined) {
    const effect = resolveExportPropsEffect(exported, exported.dev.props as never);
    exit = Effect.runSyncExit(Effect.provide(effect, SchemaValidatorLive));
    resolved.set(exported, exit);
  }
  if (Exit.isSuccess(exit)) return exit.value;
  const cause = Cause.squash(exit.cause);
  throw devValueFailure(
    new ExportDevValueError({
      service: nameOfStoredId(getDescriptorIdentity(exported.service)),
      missing: "props",
      detail: `dev.props fails the props schema: ${cause instanceof Error ? cause.message : String(cause)}`,
    }),
  );
}

/**
 * Adds `props` to the context of a handler whose service has an export in this process (design D6):
 * read on use, so a missing development value fails only the handler that reads it. A test's props
 * on the context (design D21) take the place of the `dev` props.
 * @param context - The context, not yet frozen.
 * @param ownerId - Stored ID of the handler's descriptor.
 * @returns The same object.
 * @experimental
 */
export function withExportProps<Context extends object>(
  context: Context,
  ownerId: string,
): Context {
  const name = nameOfStoredId(ownerId);
  const exported = exportedServiceOf(name);
  if (exported === undefined) return context;
  const service = name.split(".")[0] ?? "";
  // A test's props (design D21) take the place of the `dev` props.
  const given = testPropsOf(context, service);
  Object.defineProperty(context, "props", {
    enumerable: true,
    get: () =>
      given === undefined ? exportDevProps(exported) : validatedTestProps(exported, given, service),
  });
  return context;
}

/**
 * The function `context.hooks.<service>.<word>` calls: the given replacement, else the `dev`
 * implementation, else the hook's default; each validates its input and output.
 * @param name - The hook's full name, `<service>.<word>`.
 * @param replacement - A test's replacement, given through `clients`.
 * @returns The callable; one with no implementation rejects when called.
 * @experimental
 */
export function exportHookClient(
  name: string,
  replacement: unknown,
): (input: unknown) => Promise<unknown> {
  const [service = "", word = ""] = name.split(".");
  return async (input) => {
    const exported = exportedServiceOf(service);
    const hook = exported?.hooks[word] as ExportHookAny | undefined;
    if (typeof replacement === "function") return replacement(input) as unknown;
    if (exported === undefined || hook === undefined)
      throw devValueFailure(
        new ExportDevValueError({
          service,
          missing: `the hook ${word}`,
          detail: "no export.ts declares it",
        }),
      );
    const run = (exported.dev.hooks as Readonly<Record<string, unknown>> | undefined)?.[word];
    const implementation = typeof run === "function" ? run : hook.default;
    if (typeof implementation !== "function")
      throw devValueFailure(
        new ExportDevValueError({
          service,
          missing: `the hook ${word}`,
          detail: "it has no default and dev.hooks does not implement it",
        }),
      );
    const value = await checked(hook.input, input);
    return checked(hook.output, await implementation(value));
  };
}

/** The failure a handler sees: a defect that keeps the public code and message. */
function devValueFailure(error: ExportDevValueError): UnexpectedDefect {
  return unexpectedDefect(error, { code: error.code, message: error.message });
}

/** Validates a value against a hook schema, applying its defaults; a failure keeps its issues. */
function checked(schema: StandardSchemaV1, value: unknown): Promise<unknown> {
  return Effect.runPromise(Effect.provide(validateEffect(schema, value), SchemaValidatorLive));
}
