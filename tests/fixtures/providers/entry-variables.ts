/**
 * The four scenarios of "Provider entries read their own names", run against one adapter of an
 * integration package; they hold for `database`, `cache` and `storage` entries too. Each package's
 * test passes its own adapter function, so every adapter is exercised through `defineApp`: an entry reads
 * `<KEY>_<NAME>`, then `<NAME>`; the entry `default` reads `<NAME>` only; an option that names a
 * variable wins; and two entries of one adapter without options pass and read their own names.
 * Values are resolved with `resolveProviderConnection`, the step startup runs, so no service is
 * started.
 */
import { describe, expect, test } from "bun:test";
import { defineApp, defineEnv } from "relkit/config";
import { resolveProviderConnection } from "relkit/provider";
import type {
  CapabilityProfiles,
  ConnectionAdapter,
  EntryAdapter,
  ProviderEntryVariableCase,
  Resolve,
  Values,
} from "./entry-variables.types.ts";

export type { ProviderEntryVariableCase } from "./entry-variables.types.ts";

/**
 * Registers the four scenarios as tests for one adapter.
 * @typeParam Adapter - The adapter type the package's function returns.
 * @param name - The adapter function's name, used in the test titles.
 * @param scenario - The adapter function, its option form and the variable that option names.
 */
export function providerEntryVariableScenarios<Adapter extends EntryAdapter>(
  name: string,
  scenario: ProviderEntryVariableCase<Adapter>,
): void {
  const names = Object.values(scenario.make().variables ?? {}).map((variable) => variable.name);
  const capability = scenario.make().capability.id;
  const store = scenario.store ?? "providers";
  const resolve: Resolve<Adapter> = (entries, key, values) =>
    resolveProviderConnection(entryAdapter({ [store]: entries }, capability, key), {
      profile: key,
      values,
    });
  describe(`${name}() entries read their own names`, () => {
    test("has variables to read", () => expect(names.length).toBeGreaterThan(0));
    test("an entry reads <KEY>_<NAME>, then <NAME>", () => prefixedFirst(scenario, names, resolve));
    test("the entry default reads <NAME> only", () => defaultPlain(scenario, names, resolve));
    test("an option that names a variable wins", () => optionWins(scenario, names, resolve));
    test("two entries without options pass and read their own names", () =>
      twoEntries(scenario, names, resolve));
  });
}

/**
 * An entry reads `<KEY>_<NAME>` when it is set, else `<NAME>`.
 * @param scenario - The adapter case. @param names - Its variable names.
 * @param resolve - Resolves an entry's connection.
 */
function prefixedFirst<Adapter extends EntryAdapter>(
  scenario: ProviderEntryVariableCase<Adapter>,
  names: readonly string[],
  resolve: Resolve<Adapter>,
): void {
  const entries = { transactional: scenario.make() };
  const both = resolve(entries, "transactional", {
    ...valuesOf(names, "plain"),
    ...valuesOf(names, "own", "TRANSACTIONAL_"),
  });
  const plain = resolve(entries, "transactional", valuesOf(names, "plain"));
  for (const [field, variable] of fields(scenario.make())) {
    expect(both[field]).toBe(valueOf("own", `TRANSACTIONAL_${variable}`));
    expect(plain[field]).toBe(valueOf("plain", variable));
  }
}

/**
 * The entry `default` reads `<NAME>`, even when `DEFAULT_<NAME>` is set.
 * @param scenario - The adapter case. @param names - Its variable names.
 * @param resolve - Resolves an entry's connection.
 */
function defaultPlain<Adapter extends EntryAdapter>(
  scenario: ProviderEntryVariableCase<Adapter>,
  names: readonly string[],
  resolve: Resolve<Adapter>,
): void {
  const values = { ...valuesOf(names, "plain"), ...valuesOf(names, "own", "DEFAULT_") };
  const resolved = resolve({ default: scenario.make() }, "default", values);
  for (const [field, variable] of fields(scenario.make()))
    expect(resolved[field]).toBe(valueOf("plain", variable));
}

/**
 * A field an option names reads that variable, not the prefixed or plain name.
 * @param scenario - The adapter case. @param names - Its variable names.
 * @param resolve - Resolves an entry's connection.
 */
function optionWins<Adapter extends EntryAdapter>(
  scenario: ProviderEntryVariableCase<Adapter>,
  names: readonly string[],
  resolve: Resolve<Adapter>,
): void {
  const values = {
    ...valuesOf(names, "plain"),
    ...valuesOf(names, "own", "NEWS_"),
    ...valuesOf(scenario.others ?? [], "option"),
    [scenario.variable]: valueOf("option", scenario.variable),
  };
  expect(resolve({ news: scenario.named() }, "news", values)[scenario.field]).toBe(
    valueOf("option", scenario.variable),
  );
}

/**
 * Two entries of one adapter without options build, and each reads its own prefixed names.
 * @param scenario - The adapter case. @param names - Its variable names.
 * @param resolve - Resolves an entry's connection.
 */
function twoEntries<Adapter extends EntryAdapter>(
  scenario: ProviderEntryVariableCase<Adapter>,
  names: readonly string[],
  resolve: Resolve<Adapter>,
): void {
  const entries = { transactional: scenario.make(), marketing: scenario.make() };
  const values = {
    ...valuesOf(names, "transactional", "TRANSACTIONAL_"),
    ...valuesOf(names, "marketing", "MARKETING_"),
  };
  const transactional = resolve(entries, "transactional", values);
  const marketing = resolve(entries, "marketing", values);
  for (const [field, variable] of fields(scenario.make())) {
    expect(transactional[field]).toBe(valueOf("transactional", `TRANSACTIONAL_${variable}`));
    expect(marketing[field]).toBe(valueOf("marketing", `MARKETING_${variable}`));
  }
}

/**
 * Builds the application with these entries and returns one entry's adapter as `defineApp`
 * normalized it, with the variable references of the fields no option gives.
 * @param stores - The entries by `defineApp` key, such as `{ providers: { email: resend() } }`.
 * @param capability - The capability whose profile to read.
 * @param key - The entry key.
 * @returns The normalized adapter.
 */
function entryAdapter(
  stores: Readonly<Record<string, Readonly<Record<string, EntryAdapter>>>>,
  capability: string,
  key: string,
): ConnectionAdapter {
  // The entries' adapter types vary by package, so the call goes through Reflect.apply.
  const application: object = Reflect.apply(defineApp, undefined, [
    { env: defineEnv({}), ...stores },
  ]);
  // defineApp puts each capability's normalized profiles under the capability's id.
  const normalized: CapabilityProfiles = Reflect.get(application, capability);
  return normalized.profiles[key]!.adapter;
}

/**
 * Lists each field and the variable it reads.
 * @param adapter - The adapter without options.
 * @returns Field and variable name pairs.
 */
function fields(adapter: EntryAdapter): readonly (readonly [string, string])[] {
  return Object.entries(adapter.variables ?? {}).map(([field, variable]) => [field, variable.name]);
}

/**
 * Gives every name a value that says which set it came from.
 * @param names - The adapter's variable names.
 * @param tag - The set, such as `plain` or `own`.
 * @param prefix - Written before each name, such as `TRANSACTIONAL_`.
 * @returns Variable values by name.
 */
function valuesOf(names: readonly string[], tag: string, prefix = ""): Values {
  return Object.fromEntries(names.map((name) => [`${prefix}${name}`, valueOf(tag, prefix + name)]));
}

/**
 * A value that names its set and variable and parses as a URL, so URL fields accept it.
 * @param tag - The set the value belongs to.
 * @param name - The variable the value is set under.
 * @returns The value.
 */
function valueOf(tag: string, name: string): string {
  return `https://${tag}.example.test/${name.toLowerCase()}`;
}
