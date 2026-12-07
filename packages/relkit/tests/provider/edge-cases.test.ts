import { expect, test } from "vitest";
import { Effect } from "effect";
import {
  createBindingValueRef,
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
  defineProviderFeature,
  isBindingValueRef,
  normalizeProviderBinding,
  normalizeProviderProfiles,
  normalizeProviderProfilesEffect,
  normalizeProviderSource,
  resolveProviderConnection,
  selectProviderProfile,
} from "../../src/provider/index.js";
const cache = defineProviderCapability("cache");
const redis = defineIntegrationReference("redis");
const behavior = defineProviderBehavior({});
function adapter(
  fields: Readonly<Record<string, Parameters<typeof defineConnectionContract>[0][string]>>,
  connection: Readonly<Record<string, string | ReturnType<typeof createBindingValueRef>>> = {},
) {
  return defineProviderAdapter({
    integration: redis,
    capability: cache,
    adapterId: "redis",
    connectionContract: defineConnectionContract(fields),
    connection,
    behavior,
  });
}
test("rejects duplicate normalized fields", () => {
  expect(() => defineConnectionContract({ " url ": {}, url: {} })).toThrow(
    'Duplicate connection field "url"',
  );
});

test("binding reference predicate works through its synchronous adapter", () => {
  expect(isBindingValueRef(createBindingValueRef("URL", "string"))).toBe(true);
  expect(isBindingValueRef({ kind: "binding-value-ref", name: "URL" })).toBe(false);
});
test("rejects mismatched feature capability", () => {
  const bucket = defineProviderCapability("bucket");
  const feature = defineProviderFeature(bucket, "versioned");
  expect(() =>
    defineProviderAdapter({
      integration: redis,
      capability: cache,
      adapterId: "redis",
      connectionContract: defineConnectionContract({}),
      connection: {},
      behavior,
      features: [feature as never],
    }),
  ).toThrow('Provider feature capability must be "cache"');
});
test("rejects empty and duplicate normalized profile maps", () => {
  expect(() => normalizeProviderProfiles(cache, {})).toThrow(
    "cache provider profiles must not be empty",
  );
  expect(() =>
    normalizeProviderProfiles(cache, {
      " requests ": adapter({}),
      requests: adapter({}),
    }),
  ).toThrow('Duplicate cache provider profile "requests"');
});
test("rejects malformed source wrappers and unknown wrapper kinds", () => {
  const value = adapter({});
  expect(() => normalizeProviderSource(null as never)).toThrow(
    "Provider source wrappers cannot be nested",
  );
  expect(() => normalizeProviderSource({ kind: "other", adapter: value } as never)).toThrow(
    "Invalid provider source descriptor",
  );
  expect(() => normalizeProviderSource({ kind: "other", adapter: {} } as never)).toThrow(
    "Provider source wrappers cannot be nested",
  );
});
test("resolves optional, defaulted, and missing connection fields", () => {
  const named = createBindingValueRef("CACHE_URL", "string");
  const target = adapter(
    {
      named: { required: false },
      defaulted: { default: "fallback" },
      absent: { required: false },
    },
    { named },
  );
  expect(resolveProviderConnection(target, { profile: "default" })).toEqual({
    defaulted: "fallback",
  });
  const withNamedDefault = adapter({ named: { default: "fallback" } }, { named });
  expect(resolveProviderConnection(withNamedDefault, { profile: "default" })).toEqual({
    named: "fallback",
  });
  expect(() =>
    resolveProviderConnection(adapter({ required: {} }), { profile: "default" }),
  ).toThrow('connection field "required" is required');
});
test("keeps output order", () => {
  const target = adapter({ b: {}, a: {} }, { b: "2", a: "1" });
  expect(Object.keys(resolveProviderConnection(target, { profile: "default" }))).toEqual([
    "a",
    "b",
  ]);
});
test("de-duplicates required features", () => {
  const profiles = normalizeProviderProfiles(cache, adapter({}));
  const selection = selectProviderProfile(profiles, { descriptorId: "cart" });
  const binding = normalizeProviderBinding(selection, {
    descriptorId: "cart",
    requiredFeatures: [],
  });
  expect(binding.source.kind).toBe("connected");
  expect(() =>
    normalizeProviderBinding(selection, {
      descriptorId: "cart",
      requiredFeatures: ["missing", "missing"],
    }),
  ).toThrow("missing features");
  expect(
    Effect.runSync(
      Effect.catchTag(
        normalizeProviderProfilesEffect(cache, {}),
        "ProviderValidationError",
        (error) => Effect.succeed(error.code),
      ),
    ),
  ).toBe("INVALID_PROFILE");
});
