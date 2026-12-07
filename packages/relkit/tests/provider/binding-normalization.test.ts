import { expect, test } from "vitest";
import {
  ProviderFeatureMismatchError,
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
  defineProviderFeature,
  normalizeProviderBinding,
  normalizeProviderProfiles,
  selectProviderProfile,
} from "../../src/provider/index.js";

const cache = defineProviderCapability("cache");
const redis = defineIntegrationReference("redis");

test("validates features and projects the adapter's behavior", () => {
  const adapter = defineProviderAdapter({
    integration: redis,
    capability: cache,
    adapterId: "redis",
    connectionContract: defineConnectionContract({ url: {} }),
    connection: { url: "redis://cache" },
    behavior: defineProviderBehavior({ keyPrefix: "commerce" }),
    features: [defineProviderFeature(cache, "atomicIncrement")],
  });
  const profiles = normalizeProviderProfiles(cache, { requests: adapter });
  const selection = selectProviderProfile(profiles, { descriptorId: "cart" });
  const binding = normalizeProviderBinding(selection, {
    descriptorId: "cart",
    requiredFeatures: ["atomicIncrement"],
  });

  expect(binding).toMatchObject({
    capability: "cache",
    profile: "requests",
    adapter: {
      integrationId: "redis",
      adapterId: "redis",
      behavior: { keyPrefix: "commerce" },
      features: ["atomicIncrement"],
    },
    source: { kind: "connected" },
  });
  expect(Object.isFrozen(binding)).toBe(true);
});

test("reports logical resource, profile, and every missing feature", () => {
  const adapter = defineProviderAdapter({
    integration: redis,
    capability: cache,
    adapterId: "redis",
    connectionContract: defineConnectionContract({ url: {} }),
    connection: { url: "redis://cache" },
    behavior: defineProviderBehavior({}),
  });
  const selection = selectProviderProfile(normalizeProviderProfiles(cache, adapter), {
    descriptorId: "cart",
  });
  let error: unknown;
  try {
    normalizeProviderBinding(selection, {
      descriptorId: "cart",
      requiredFeatures: ["atomicIncrement", "compareAndSet"],
    });
  } catch (cause) {
    error = cause;
  }
  expect(error).toBeInstanceOf(ProviderFeatureMismatchError);
  expect(error).toBeInstanceOf(TypeError);
  expect(error).toMatchObject({
    capability: "cache",
    profile: "default",
    descriptorId: "cart",
    features: ["atomicIncrement", "compareAndSet"],
  });
});
