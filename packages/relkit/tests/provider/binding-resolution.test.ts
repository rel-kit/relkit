import { expect, test } from "vitest";
import {
  ProviderBindingResolutionError,
  createBindingValueRef,
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
  resolveProviderConnection,
} from "../../src/provider/index.js";

const cache = defineProviderCapability("cache");
const integration = defineIntegrationReference("redis");

test("resolves named, fallback, and default values", () => {
  const adapter = defineProviderAdapter({
    integration,
    capability: cache,
    adapterId: "redis",
    connectionContract: defineConnectionContract({
      url: { authoredValue: "fallback", sensitive: true },
      timeoutMs: { authoredValue: "fallback" },
      tls: { required: false, default: true },
    }),
    connection: {
      url: createBindingValueRef("CACHE_URL", "secret-string"),
      timeoutMs: 500,
    },
    behavior: defineProviderBehavior({}),
  });

  const named = resolveProviderConnection(adapter, {
    profile: "requests",
    values: { CACHE_URL: "redis://runtime" },
  });
  expect(named).toEqual({ url: "redis://runtime", timeoutMs: 500, tls: true });
  expect(Object.isFrozen(named)).toBe(true);
});

test("reports missing names without values", () => {
  const adapter = defineProviderAdapter({
    integration,
    capability: cache,
    adapterId: "redis",
    connectionContract: defineConnectionContract({ url: { sensitive: true } }),
    connection: { url: createBindingValueRef("CACHE_URL", "secret-string") },
    behavior: defineProviderBehavior({}),
  });

  let error: unknown;
  try {
    resolveProviderConnection(adapter, { profile: "requests" });
  } catch (cause) {
    error = cause;
  }
  expect(error).toBeInstanceOf(ProviderBindingResolutionError);
  expect(error).toBeInstanceOf(TypeError);
  expect(error).toMatchObject({
    code: "MISSING_CONNECTION_VALUE",
    bindingId: "cache.requests",
    field: "url",
  });
  expect(String(error)).toContain('requires binding value "CACHE_URL"');
});
