/**
 * Props and hook replacements for exported and imported services in tests (design D21, Labs).
 * `invokeFunction` and `createTestApplication` put them on the base context of each invocation under
 * the symbol `relkit/services` reads, so nested invocations see them too. In a package's own tests the
 * export's `dev` values apply where a test gives none; in an application they replace an import's
 * props and hook implementations.
 */
import type { InvocationContextOptions } from "relkit/engine";
import { makeContext } from "relkit/invocation";

/**
 * Props by service name, as handlers name the service (`paymentGateway`): each replaces the export's
 * `dev` props, or an import's props, and is validated against the export's schema with defaults.
 * @experimental
 */
export type TestServiceProps = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/**
 * Hook replacements by service name, then hook word: `{ payments: { customer: async (id) => … } }`.
 * @experimental
 */
export type TestServiceHooks = Readonly<
  Record<string, Readonly<Record<string, (input: never) => unknown>>>
>;

/**
 * What a test gives for its services.
 * @experimental
 */
export interface TestServiceValues {
  /** Props by service name. */
  readonly props?: TestServiceProps;
  /** Hook replacements by service name, then hook word. */
  readonly hooks?: TestServiceHooks;
}

/**
 * The key `relkit/services` reads a test's values from; a registered symbol, so every copy of relkit
 * in the process reads the same one.
 */
const SERVICE_TEST_VALUES = Symbol.for("relkit.service-test-values@1");

/** A context factory as the engine calls it. */
type ContextFactory<Context> = (options: InvocationContextOptions) => Context | Promise<Context>;

/**
 * Whether a test gives any service values.
 * @param values - The test's values.
 * @returns True when it gives props or hooks.
 * @experimental
 */
export function hasServiceTestValues(values: TestServiceValues): boolean {
  return values.props !== undefined || values.hooks !== undefined;
}

/**
 * Puts a test's values on every context a factory makes; without a factory, on the engine's default.
 * Values the factory's context already carries are kept for every service the test does not name.
 * @typeParam Context - Handler context carrying cancellation authority.
 * @param factory - The test's context factory, if any.
 * @param values - The test's values.
 * @returns A factory whose contexts carry the values.
 * @experimental
 */
export function withServiceTestValues<Context extends { readonly signal: AbortSignal }>(
  factory: ContextFactory<Context> | undefined,
  values: TestServiceValues,
): ContextFactory<Context> {
  return async (options) => {
    const base =
      factory === undefined
        ? await makeContext<Context>(
            undefined,
            options.invocation,
            options.signal,
            options.env,
            options.time,
          )
        : await factory(options);
    return { ...base, [SERVICE_TEST_VALUES]: merged(base, values) };
  };
}

/** The values a base context already carries, such as a test application's, joined by service. */
function merged(base: object, values: TestServiceValues): TestServiceValues {
  const earlier = (base as { readonly [SERVICE_TEST_VALUES]?: TestServiceValues })[
    SERVICE_TEST_VALUES
  ];
  if (earlier === undefined) return values;
  return {
    props: { ...earlier.props, ...values.props },
    hooks: { ...earlier.hooks, ...values.hooks },
  };
}

/**
 * Puts a test's values on a context patch, as `createTestApplication` passes it to its runtime.
 * @param context - The mutable patch.
 * @param values - The test's values.
 * @experimental
 */
export function patchServiceTestValues(
  context: Record<PropertyKey, unknown>,
  values: TestServiceValues,
): void {
  if (hasServiceTestValues(values)) context[SERVICE_TEST_VALUES] = values;
}
