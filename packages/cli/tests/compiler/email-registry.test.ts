/**
 * An email entry's adapter declares what it can do as data in its `behavior` value. `relkit check`
 * reads it from the application descriptor without loading the adapter's runtime module, and the
 * generated context registry carries it per entry through `EmailEntries`.
 */
import { defineEnv } from "relkit/config";
import { defineEmailBehavior } from "relkit/emails/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";
import { defineApp } from "relkit";
import { expect, it } from "vitest";
import { generateContextRegistry } from "../../src/compiler/context-registry.js";
import { snapshotDescriptor } from "../../src/compiler/discovery/evaluator-snapshot.js";
import { normalizeCompilation } from "../../src/compiler/index.js";

function mailer() {
  return defineProviderAdapter({
    integration: defineIntegrationReference("test-mail"),
    capability: defineProviderCapability("email"),
    adapterId: "test-mail",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: defineEmailBehavior({
      status: true,
      batch: { max: 100, attachments: false, schedule: false },
    }),
  });
}

function registryFor(application: ReturnType<typeof defineApp>): string {
  const entry = {
    exportName: "default",
    reference: { module: "relkit.config.ts" },
    descriptor: snapshotDescriptor(application as never),
  };
  return generateContextRegistry([entry] as never, { projectRoot: "/app" });
}

it("records each email entry's capabilities in the graph without loading its runtime", () => {
  const application = defineApp({ id: "mail", env: defineEnv({}), providers: { email: mailer() } });
  const result = normalizeCompilation({
    descriptors: [application],
    runtimeIntegrationPackages: [
      {
        integrationId: "test-mail",
        // No such package is installed: the check reads the descriptor, not `./runtime`.
        packageName: "@relkit/test-mail-not-installed",
        packageVersion: "0.1.0",
        exportName: "./runtime",
        registrations: [{ capability: "email", adapterId: "test-mail", protocolVersion: 1 }],
      },
    ],
  });
  expect(result.diagnostics).toEqual([]);
  const nodes = JSON.parse(result.outputs.graph).nodes as readonly Record<string, unknown>[];
  const entry = nodes.find((node) => node.kind === "provider" && node.capability === "email");
  expect(entry).toMatchObject({
    profile: "email",
    adapter: {
      adapterId: "test-mail",
      behavior: {
        capabilities: { status: true, batch: { max: 100, attachments: false, schedule: false } },
      },
    },
  });
});

it("carries the email entries in the context registry, byte for byte stable", () => {
  const application = defineApp({ id: "mail", env: defineEnv({}), providers: { email: mailer() } });
  const first = registryFor(application);
  expect(first).toContain(
    'type RelkitEmailEntries = import("relkit/emails/provider").EmailEntriesOf<typeof import("../../relkit.config.js")["default"]>;',
  );
  expect(first).toContain("    interface EmailEntries extends RelkitEmailEntries {}");
  expect(registryFor(application)).toBe(first);
});

it("declares no email entries for an application without one", () => {
  const registry = registryFor(defineApp({ id: "plain", env: defineEnv({}) }));
  expect(registry).not.toContain("EmailEntries");
});
