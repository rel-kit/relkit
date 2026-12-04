import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
  defineProviderFeature,
  normalizeProviderSource,
} from "../../src/provider/index.js";

test("creates detached immutable provider protocol descriptors", () => {
  const options = { keyPrefix: "commerce" };
  const cache = defineProviderCapability("cache");
  const atomicIncrement = defineProviderFeature(cache, "atomicIncrement");
  const connectionContract = defineConnectionContract({
    url: { sensitive: true },
    timeoutMs: { required: false, authoredValue: "fallback", default: 1_000 },
  });
  const adapter = defineProviderAdapter({
    integration: defineIntegrationReference("redis"),
    capability: cache,
    adapterId: "redis",
    connectionContract,
    connection: { url: "redis://127.0.0.1:6379" },
    behavior: defineProviderBehavior(options),
    features: [atomicIncrement],
  });

  options.keyPrefix = "changed";
  expect(adapter).toMatchObject({
    kind: "provider-adapter",
    protocolVersion: 1,
    adapterId: "redis",
    behavior: { value: { keyPrefix: "commerce" } },
    features: [{ capability: "cache", id: "atomicIncrement" }],
  });
  expect(Object.isFrozen(adapter)).toBe(true);
  expect(Object.isFrozen(adapter.connection)).toBe(true);
  expect(Object.isFrozen(adapter.connectionContract.fields.timeoutMs?.default)).toBe(true);
  expect(Object.isFrozen(adapter.behavior.value)).toBe(true);
});

test("rejects invalid adapter fields and duplicate features", () => {
  const cache = defineProviderCapability("cache");
  const feature = defineProviderFeature(cache, "atomicIncrement");
  const base = {
    integration: defineIntegrationReference("redis"),
    capability: cache,
    adapterId: "redis",
    connectionContract: defineConnectionContract({ url: {} }),
    behavior: defineProviderBehavior({}),
  };

  expect(() => defineProviderAdapter({ ...base, connection: { endpoint: "localhost" } })).toThrow(
    'Unknown connection field "endpoint"',
  );
  expect(() =>
    defineProviderAdapter({ ...base, connection: {}, features: [feature, feature] }),
  ).toThrow("Duplicate provider feature");
});

test("normalizes a configured adapter as a connected source", () => {
  const redis = defineIntegrationReference("redis");
  const configured = defineProviderAdapter({
    integration: redis,
    capability: defineProviderCapability("cache"),
    adapterId: "redis",
    connectionContract: defineConnectionContract({ url: { sensitive: true } }),
    connection: { url: "redis://cache.example" },
    behavior: defineProviderBehavior({}),
  });

  const normalized = normalizeProviderSource(configured);
  expect(normalized).toMatchObject({ source: { kind: "connected" } });
  expect(Object.isFrozen(normalized)).toBe(true);
  expect(Object.isFrozen(normalized.source)).toBe(true);
});

test("rejects unconfigured plain adapters and source wrappers", () => {
  const deferred = defineProviderAdapter({
    integration: defineIntegrationReference("redis"),
    capability: defineProviderCapability("cache"),
    adapterId: "redis",
    connectionContract: defineConnectionContract({ url: {} }),
    connection: {},
    behavior: defineProviderBehavior({}),
  });

  expect(() => normalizeProviderSource(deferred)).toThrow(
    "cache.redis is missing connection fields: url",
  );
  expect(() =>
    normalizeProviderSource({ kind: "provider-local-source", adapter: deferred } as never),
  ).toThrow("Invalid provider source descriptor");
});

test("rejects a previous provider protocol without adapting it", () => {
  expect(() =>
    normalizeProviderSource({ kind: "provider-adapter", protocolVersion: 0 } as never),
  ).toThrow("Provider protocol version 0 is unsupported");
});

test("keeps provider declaration and normalization code free of I/O", () => {
  for (const source of [
    "protocol-builders.ts",
    "source-normalization.ts",
    "profile-normalization.ts",
    "binding-normalization.ts",
    "binding-resolution.ts",
  ]) {
    const contents = readFileSync(new URL(`../../src/provider/${source}`, import.meta.url), "utf8");
    expect(contents).not.toMatch(/node:(?:fs|process)|\b(?:process|Bun\.file|readFile)\b/);
  }
});
