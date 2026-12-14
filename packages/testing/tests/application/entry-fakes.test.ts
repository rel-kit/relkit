/**
 * The scenarios of the `provider-bindings` delta for test replacements: `fakes: "all"`, `replace`
 * keyed as the configuration is, `app.fakes.<key>.<entry>` with the category under `providers`,
 * the flat map, the failure of an entry without a fake, and the earlier options with their warning.
 */
import { expect, it } from "@effect/vitest";
import { Cause, Effect, Exit } from "effect";
import { afterEach, beforeEach } from "vitest";
import { resetDeprecationWarnings } from "relkit/diagnostics";
import { createDurableFake } from "../../src/fake-durable-providers.js";
import { CATEGORY_ENTRIES, FLAT_ENTRIES, graphOf, withApplication } from "./entry-fakes.fixture.js";

const REPORTER = Symbol.for("relkit.diagnostics.reporter");
const warnings: { readonly code: string; readonly message: string }[] = [];

beforeEach(() => {
  resetDeprecationWarnings();
  warnings.length = 0;
  Reflect.set(globalThis, REPORTER, (warning: (typeof warnings)[number]) => warnings.push(warning));
});
afterEach(() => void Reflect.deleteProperty(globalThis, REPORTER));

const categoryGraph = graphOf([
  ["bucket", "assets"],
  ["cache", "requests"],
  ["email", "transactional"],
  ["email", "marketing"],
  ["job", "default"],
]);

/** Runs an application start that must fail and returns its error text. */
const failure = (effect: Effect.Effect<unknown, unknown>) =>
  Effect.map(Effect.exit(effect), (exit) => {
    expect(Exit.isFailure(exit)).toBe(true);
    return Exit.isFailure(exit) ? String(Cause.squash(exit.cause)) : "";
  });

it.effect("gives every entry its fake under fakes: all", () =>
  withApplication(CATEGORY_ENTRIES, categoryGraph, { fakes: "all" }, ({ fakes }) => {
    expect(fakes.storage.assets).toBe(fakes.createBucket("provider.bucket.assets").provider);
    expect(fakes.cache.requests).toBe(fakes.createCache("provider.cache.requests").provider);
    expect(fakes.providers.jobs?.default).toBeDefined();
    expect(fakes.providers.email?.transactional).toBeDefined();
    expect(warnings).toEqual([]);
  }),
);

it.effect("replaces one entry and fakes the rest", () => {
  const assets = { kind: "my-bucket" };
  return withApplication(
    CATEGORY_ENTRIES,
    categoryGraph,
    { fakes: "all", replace: { storage: { assets } } },
    ({ fakes }) => {
      expect(fakes.storage.assets).toBe(assets);
      expect(fakes.cache.requests).toBe(fakes.createCache("provider.cache.requests").provider);
    },
  );
});

it.effect("fails the start of a binding that cannot start when nothing is asked for", () =>
  Effect.map(
    failure(withApplication(CATEGORY_ENTRIES, graphOf([["bucket", "assets"]]), {}, () => 0)),
    (text) => expect(text).toContain("assets"),
  ),
);

it.effect("keeps the capability-keyed providers option with a warning that names replace", () => {
  const assets = { kind: "my-bucket" };
  return withApplication(
    CATEGORY_ENTRIES,
    graphOf([["bucket", "assets"]]),
    { providers: { bucket: { assets } } },
    ({ fakes }) => {
      expect(fakes.storage.assets).toBe(assets);
      expect(fakes.providers.bucket?.assets).toBe(assets);
      expect(warnings.map(({ code }) => code)).toEqual(["RELKIT_DEPRECATED_TEST_PROVIDERS"]);
      expect(warnings[0]!.message).toContain("replace");
    },
  );
});

it.effect('keeps resourceProviders: "fake" with a warning that names fakes: "all"', () =>
  withApplication(CATEGORY_ENTRIES, categoryGraph, { resourceProviders: "fake" }, ({ fakes }) => {
    expect(fakes.storage.assets).toBe(fakes.createBucket("provider.bucket.assets").provider);
    expect(warnings.map(({ code }) => code)).toEqual(["RELKIT_DEPRECATED_TEST_PROVIDERS"]);
    expect(warnings[0]!.message).toContain('fakes: "all"');
  }),
);

it.effect("fails fakes: all for an entry without a fake, naming the entry and replace", () => {
  const entries = { "providers.ai": { smart: ["model"] } };
  const graph = graphOf([["model", "smart"]]);
  return Effect.gen(function* () {
    const text = yield* failure(withApplication(entries, graph, { fakes: "all" }, () => 0));
    expect(text).toContain("providers.ai.smart has no test fake");
    expect(text).toContain("replace: { providers: { ai: { smart: fake } } }");
    const model = { kind: "my-model" };
    const replace = { providers: { ai: { smart: model } } };
    yield* withApplication(entries, graph, { fakes: "all", replace }, ({ fakes }) =>
      expect(fakes.providers.ai?.smart).toBe(model),
    );
  });
});

it.effect("addresses a provider entry with its category", () => {
  const marketing = { kind: "my-email" };
  return withApplication(
    CATEGORY_ENTRIES,
    categoryGraph,
    { fakes: "all", replace: { providers: { email: { marketing } } } },
    ({ fakes }) => {
      expect(fakes.providers.email?.marketing).toBe(marketing);
      expect(fakes.providers.email?.transactional).toBeDefined();
      expect(fakes.providers.email?.transactional).not.toBe(marketing);
    },
  );
});

it.effect("addresses the flat map as it is written", () => {
  const graph = graphOf([
    ["bucket", "assets"],
    ["email", "email"],
    ["job", "default"],
  ]);
  const email = { kind: "my-email" };
  return withApplication(
    FLAT_ENTRIES,
    graph,
    { fakes: "all", replace: { providers: { email } } },
    ({ fakes }) => {
      expect(fakes.providers.email).toBe(email);
      expect(fakes.providers.default).toBeDefined();
    },
  );
});

it.effect("reaches a flat entry through its category", () =>
  Effect.gen(function* () {
    const jobs = yield* Effect.promise(() => createDurableFake("job", "default"));
    yield* withApplication(
      FLAT_ENTRIES,
      graphOf([["job", "default"]]),
      { replace: { providers: { jobs: { default: jobs } } } },
      ({ fakes }) => expect(fakes.providers.default).toBe(jobs.provider),
    );
  }),
);

it.effect("rejects a replacement that names no entry", () =>
  Effect.map(
    failure(
      withApplication(
        CATEGORY_ENTRIES,
        categoryGraph,
        { replace: { storage: { missing: {} } } },
        () => 0,
      ),
    ),
    (text) => expect(text).toContain("replace.storage.missing names no entry"),
  ),
);

it.effect("reads a category over a flat entry of the same name", () => {
  const email = { kind: "my-email" };
  return withApplication(
    FLAT_ENTRIES,
    graphOf([["email", "email"]]),
    { replace: { providers: { email: { email } } } },
    ({ fakes }) => expect(fakes.providers.email).toBe(email),
  );
});
