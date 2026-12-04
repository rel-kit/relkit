/**
 * Checks immutable application normalization and authoring validation against
 * real provider descriptors. These constructors do not acquire runtime resources.
 */
import { expect, test } from "vitest";
import { defineEnv } from "../../src/config/index.js";
import {
  createBindingValueRef,
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
} from "../../src/provider/index.js";
import { defineApp } from "../../src/app/define-app.js";

const cache = (url: string | ReturnType<typeof createBindingValueRef>) =>
  defineProviderAdapter({
    integration: defineIntegrationReference("redis"),
    capability: defineProviderCapability("cache"),
    adapterId: "redis",
    connectionContract: defineConnectionContract({ url: { sensitive: true } }),
    connection: { url },
    behavior: defineProviderBehavior({}),
  });

test("defines one immutable application topology from named entries", () => {
  const telemetry = {
    redaction: { mode: "off" as "off" | "development-redacted" },
    localRetention: { maxRecords: 128 },
  };
  const app = defineApp({
    id: "commerce-api",
    env: defineEnv({}),
    cache: { default: cache(createBindingValueRef("CACHE_URL", "secret-string")) },
    telemetry,
    server: { port: 4000 },
    inspector: { enabled: true, connection: { port: 4001 } },
    deployment: { engine: "pulumi", host: "aws" },
  });

  telemetry.redaction.mode = "development-redacted";
  expect(app).toMatchObject({
    kind: "app",
    id: "commerce-api",
    cache: {
      capability: "cache",
      profiles: { default: { source: { kind: "connected" } } },
    },
    defaults: { cache: "default" },
    entries: { cache: { default: ["cache"] } },
    telemetry: { redaction: { mode: "off" }, localRetention: { maxRecords: 128 } },
    server: { port: 4000 },
    inspector: { enabled: true, connection: { host: "127.0.0.1", port: 4001 } },
    deployment: { engine: "pulumi", host: "aws" },
  });
  expect(Object.isFrozen(app)).toBe(true);
  expect(Object.isFrozen(app.cache?.profiles.default)).toBe(true);
  expect(Object.isFrozen(app.telemetry)).toBe(true);
});

test("names profiles by entry key and selects the entry default, else the only one", () => {
  const env = defineEnv({});
  const app = defineApp({
    env,
    cache: {
      requests: cache("redis://requests"),
      timeline: cache("redis://timeline"),
    },
  });
  expect(Object.keys(app.cache?.profiles ?? {})).toEqual(["requests", "timeline"]);
  expect(app.defaults.cache).toBeUndefined();
  expect(defineApp({ env, cache: { timeline: cache("redis://timeline") } }).defaults.cache).toBe(
    "timeline",
  );
  expect(() => defineApp({ env, defaults: { cache: "requests" } } as never)).toThrow(
    '"defaults" is not a defineApp key.',
  );
});

test("rejects plural and unknown application options", () => {
  expect(() => Reflect.apply(defineApp, undefined, [{ env: defineEnv({}), caches: {} }])).toThrow(
    'Unknown defineApp option "caches"',
  );
  expect(() =>
    Reflect.apply(defineApp, undefined, [{ env: defineEnv({}), observability: {} }]),
  ).toThrow('Unknown defineApp option "observability"');
  expect(() =>
    Reflect.apply(defineApp, undefined, [
      { env: defineEnv({}), telemetry: { bodyCapture: { mode: "off" } } },
    ]),
  ).toThrow('Unknown telemetry option "bodyCapture"');
});
