/**
 * A test's props and hook replacements for exported and imported services (design D21, Labs).
 * `@relkit/testing` puts them on the base context of an invocation under a registered symbol, so they
 * reach every nested invocation without a new engine option. An application never sets the symbol, so
 * its props and hooks are unchanged. Props given here are validated against the export's schema, with
 * defaults applied, and a rejected value fails the handler that reads `context.props` with
 * `RELKIT_SERVICE_IMPORT_PROPS_INVALID`.
 */
import { Cause, Effect, Exit } from "effect";
import { unexpectedDefect } from "../invocation/failure-factories.js";
import type { ExportedServiceAny } from "./export-service.types.js";
import { importPropsEffect } from "./import-checks.js";

/**
 * The key of a test's values on a context; `@relkit/testing` registers the same symbol.
 * @experimental
 */
export const SERVICE_TEST_VALUES: unique symbol = Symbol.for(
  "relkit.service-test-values@1",
) as never;

/**
 * A test's values, each keyed by service name as handlers name it (`paymentGateway`).
 * @experimental
 */
export interface ServiceTestValues {
  /** Props by service, in place of the `dev` props or the importer's props. */
  readonly props?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  /** Hook replacements by service, then hook word. */
  readonly hooks?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

const validated = new WeakMap<
  object,
  WeakMap<ExportedServiceAny, Exit.Exit<Readonly<Record<string, unknown>>, unknown>>
>();

/**
 * The test's values a context carries.
 * @param context - A handler context, or the context the engine built.
 * @returns The values; undefined outside a test.
 * @experimental
 */
export function serviceTestValuesOf(context: unknown): ServiceTestValues | undefined {
  if (context === null || typeof context !== "object") return undefined;
  const values = (context as { readonly [SERVICE_TEST_VALUES]?: unknown })[SERVICE_TEST_VALUES];
  return values !== null && typeof values === "object" ? (values as ServiceTestValues) : undefined;
}

/**
 * The props a test gives a service.
 * @param context - A handler context.
 * @param service - The service's name.
 * @returns The props as given; undefined when the test gives none.
 * @experimental
 */
export function testPropsOf(
  context: unknown,
  service: string,
): Readonly<Record<string, unknown>> | undefined {
  const props = serviceTestValuesOf(context)?.props;
  return props !== undefined && Object.hasOwn(props, service) ? props[service] : undefined;
}

/**
 * The replacement a test gives a hook.
 * @param context - A handler context.
 * @param service - The service's name.
 * @param word - The hook's word.
 * @returns The replacement function; undefined when the test gives none.
 * @experimental
 */
export function testHookOf(
  context: unknown,
  service: string,
  word: string,
): ((input: unknown) => unknown) | undefined {
  const hooks = serviceTestValuesOf(context)?.hooks;
  const own = hooks !== undefined && Object.hasOwn(hooks, service) ? hooks[service] : undefined;
  const hook = own !== undefined && Object.hasOwn(own, word) ? own[word] : undefined;
  return typeof hook === "function" ? (hook as (input: unknown) => unknown) : undefined;
}

/**
 * A test's props, validated against the export's schema with defaults applied, once per value.
 * @param exported - The export.
 * @param given - The props as the test gives them.
 * @param name - The name the error shows: the package's, or the service's.
 * @returns The frozen props.
 * @throws UnexpectedDefect with code `RELKIT_SERVICE_IMPORT_PROPS_INVALID` for a rejected value.
 * @experimental
 */
export function validatedTestProps(
  exported: ExportedServiceAny,
  given: Readonly<Record<string, unknown>>,
  name: string,
): Readonly<Record<string, unknown>> {
  let byExport = validated.get(given);
  if (byExport === undefined) validated.set(given, (byExport = new WeakMap()));
  let exit = byExport.get(exported);
  if (exit === undefined) {
    exit = Effect.runSyncExit(importPropsEffect(exported, given, name));
    byExport.set(exported, exit);
  }
  if (Exit.isSuccess(exit)) return exit.value;
  const cause = Cause.squash(exit.cause);
  const code = (cause as { readonly code?: unknown }).code;
  throw typeof code === "string" && cause instanceof Error
    ? unexpectedDefect(cause, { code, message: cause.message })
    : cause;
}
