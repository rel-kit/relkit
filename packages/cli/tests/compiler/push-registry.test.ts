/**
 * A push entry's adapter declares who holds the devices and what it can do as data in its
 * `behavior` value. `relkit check` reads it from the application descriptor without loading the
 * adapter's runtime module, and the generated context registry carries it per entry.
 */
import { defineApp } from "relkit";
import { defineEnv } from "relkit/config";
import { definePushBehavior } from "relkit/notifications/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";
import { expect, it } from "vitest";
import { generateContextRegistry } from "../../src/compiler/context-registry.js";
import { snapshotDescriptor } from "../../src/compiler/discovery/evaluator-snapshot.js";
import { normalizeCompilation } from "../../src/compiler/index.js";

const behavior = {
  targets: "device",
  addresses: ["token"],
  audiences: { maxBytes: 1_500 },
  ownedFields: ["token"],
} as const;

const pushing = () =>
  defineApp({
    id: "pushing",
    env: defineEnv({}),
    providers: {
      push: {
        default: defineProviderAdapter({
          integration: defineIntegrationReference("test-push"),
          capability: defineProviderCapability("push"),
          adapterId: "test-push",
          connectionContract: defineConnectionContract({}),
          connection: {},
          behavior: definePushBehavior(behavior),
        }),
      },
    },
  });

function registryFor(application: object): string {
  const entry = {
    exportName: "default",
    reference: { module: "relkit.config.ts" },
    descriptor: snapshotDescriptor(application as never),
  };
  return generateContextRegistry([entry] as never, { projectRoot: "/app" });
}

it("records what each push entry declares in the graph without loading its runtime", () => {
  const result = normalizeCompilation({
    descriptors: [pushing()],
    runtimeIntegrationPackages: [
      {
        integrationId: "test-push",
        // No such package is installed: the check reads the descriptor, not `./runtime`.
        packageName: "@relkit/test-push-not-installed",
        packageVersion: "0.1.0",
        exportName: "./runtime",
        registrations: [{ capability: "push", adapterId: "test-push", protocolVersion: 1 }],
      },
    ],
  });
  expect(result.diagnostics).toEqual([]);
  const nodes = JSON.parse(result.outputs.graph).nodes as readonly Record<string, unknown>[];
  expect(
    nodes.find((node) => node.kind === "provider" && node.capability === "push"),
  ).toMatchObject({ profile: "default", adapter: { adapterId: "test-push", behavior } });
});

it("carries the push entries in the context registry, byte for byte stable", () => {
  const first = registryFor(pushing());
  expect(first).toContain(
    'import("relkit/notifications/provider").PushEntriesOf<typeof import("../../relkit.config.js")["default"]>;',
  );
  expect(first).toContain("    interface PushEntries extends RelkitPushEntries {}");
  expect(registryFor(pushing())).toBe(first);
});

it("declares no push entries for an application without one", () => {
  const registry = registryFor(defineApp({ id: "plain", env: defineEnv({}) }));
  expect(registry).not.toContain("PushEntries");
});
