/** `onesignal()` as an application writes it: its options, what it declares and how it starts. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { GRAPH_VERSION, type JsonValue } from "relkit/contracts";
import type { ApplicationGraph, NotificationNode, ProviderBindingNode } from "relkit/graph";
import { createProviderRegistry } from "relkit/engine";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  onesignal,
  oneSignalBehavior,
  type OneSignalFields,
  type OneSignalOptions,
} from "../src/index.js";
import { runtimeIntegration } from "../src/runtime/index.js";
import { context, type OneSignalProvider } from "./fixture.js";
import { startOneSignalStub, type OneSignalStub } from "./onesignal-stub.js";

let stub: OneSignalStub;
beforeAll(async () => {
  stub = await startOneSignalStub();
});
afterAll(() => stub.stop());

test("it declares users and every ability, and the runtime registers the same adapter", () => {
  const descriptor = onesignal();
  const [registration] = runtimeIntegration.registrations;

  expect(descriptor.behavior.value).toEqual(oneSignalBehavior);
  expect(oneSignalBehavior).toMatchObject({
    targets: "user",
    audiences: { maxBytes: 3_000 },
    groups: true,
    languages: true,
    cancel: true,
    forget: true,
    identity: true,
  });
  expect(descriptor.adapterId).toBe(registration?.adapterId);
  expect(descriptor.capability.id).toBe(registration?.capability);
  expect(descriptor.integration.integrationId).toBe(runtimeIntegration.integrationId);
});

test("an application configures two entries with their own prefixes", () => {
  const app = defineApp({
    env: defineEnv({}),
    providers: {
      push: {
        default: onesignal({ appUrl: "https://shop.example", groupPrefix: "prod_" }),
        staff: onesignal({
          appId: "3b5a1c1e-6f0d-4c55-9d0e-2f6a4f0f7f11",
          apiKey: envVar.secret("STAFF_KEY"),
          identityKey: false,
          timeout: 15_000,
          groupPrefix: "",
        }),
      },
    },
  });

  expect(app).toBeDefined();
});

test.each([
  [{ projectId: "x" }, 'Unknown OneSignal option "projectId"'],
  [{ appId: "shop" }, "OneSignal appId must be"],
  [{ appId: envVar.secret("APP") }, "OneSignal appId must be"],
  [{ apiKey: "a key in the source" }, "OneSignal apiKey must be a secret binding"],
  [{ identityKey: "a key in the source" }, "OneSignal identityKey must be a secret binding"],
  [{ identityKey: true }, "OneSignal identityKey must be a secret binding"],
  [{ appUrl: "/orders" }, "OneSignal appUrl must be"],
  [{ timeout: 0 }, "OneSignal timeout must be"],
  [{ timeout: 2_147_483_648 }, "from 1 to 2147483647"],
  [{ groupPrefix: "a-b" }, "OneSignal groupPrefix may hold"],
  [null, "OneSignal options must be an object"],
])("the options %j are refused", (options, says) => {
  expect(() => onesignal(options as never)).toThrow(says);
});

test("the types take OneSignal's own fields and refuse the receiver", () => {
  const fields: OneSignalFields = {
    android_channel_id: "orders",
    buttons: [{ id: "track", text: "Track" }],
    send_after: "2027-01-15 09:00:00 GMT+0200",
    raw: { a_newer_field: true },
  };
  // @ts-expect-error the receiver is RelKit's to set
  const receiver: OneSignalFields = { included_segments: ["All"] };

  expect([fields, receiver]).toHaveLength(2);
});

describe("startup", () => {
  const values = () => ({
    ONESIGNAL_APP_ID: stub.account.appId,
    ONESIGNAL_API_KEY: stub.account.apiKey,
    ONESIGNAL_IDENTITY_KEY: stub.account.identityKey.replaceAll("\n", "\\n"),
  });
  const start = (bindingValues: Readonly<Record<string, string>>, options?: OneSignalOptions) =>
    createProviderRegistry({
      generationId: "generation.onesignal",
      graph: graph(options),
      runtimeIntegrationModules: [
        {
          packageName: "@relkit/onesignal",
          packageVersion: "0.0.0",
          exportName: "./runtime",
          module: { runtimeIntegration },
        },
      ],
      bindingValues,
    });

  test("a key with \\n in it starts, and signs", async () => {
    const registry = await start(values());

    const provider = registry.resolve("push", "default").value as OneSignalProvider;
    expect(await provider.identify!("user_1", context())).toHaveProperty("token");
    await registry.release();
  });

  test("identityKey: false starts without the variable", async () => {
    const { ONESIGNAL_IDENTITY_KEY: _, ...others } = values();

    const registry = await start(others, { identityKey: false });

    expect(registry.resolve("push", "default").value).toHaveProperty("send");
    await registry.release();
  });

  test.each([
    ["ONESIGNAL_IDENTITY_KEY", { ONESIGNAL_IDENTITY_KEY: "synthetic-broken-value" }],
    ["ONESIGNAL_APP_ID", { ONESIGNAL_APP_ID: "synthetic-broken-value" }],
  ])("a value of %s that cannot be used is named and never shown", async (name, broken) => {
    const error: unknown = await start({ ...values(), ...broken }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toMatchObject({ code: "RELKIT_PROVIDER_CONFIGURATION_INVALID" });
    expect(String(error)).toContain(name);
    expect(String(error)).not.toContain("synthetic-broken-value");
  });

  test("without the identity key it does not start, and the variable is named", async () => {
    const { ONESIGNAL_IDENTITY_KEY: _, ...others } = values();

    await expect(start(others)).rejects.toThrow("ONESIGNAL_IDENTITY_KEY");
  });
});

/** The graph of an application whose one notification sends through the entry. */
function graph(options?: OneSignalOptions): ApplicationGraph {
  const source = { file: "src/app.ts", line: 1, column: 1 } as const;
  const { behavior, connection, connectionContract, variables = {} } = onesignal(options);
  const binding: ProviderBindingNode = {
    kind: "provider",
    id: "provider.push.default",
    source,
    capability: "push",
    profile: "default",
    adapter: {
      integrationId: "onesignal",
      adapterId: "onesignal",
      protocolVersion: 1,
      behavior: behavior.value,
      connectionContract: connectionContract.fields,
      connection: connection as Readonly<Record<string, JsonValue>>,
      features: [],
    },
    providerSource: { kind: "connected" },
    // As the compiler does, a variable is read only for a field without a value.
    namedValues: Object.entries(variables)
      .filter(([field]) => !Object.hasOwn(connection, field))
      .map(([field, { name, type }]) => ({
        field,
        name,
        type,
        sensitive: type === "secret-string",
      })),
    deploymentRoles: [],
  };
  const notification: NotificationNode = {
    kind: "notification",
    id: "orders.shipped",
    source,
    input: null,
    channels: ["push"],
    urgency: "active",
    broadcast: false,
    profile: "default",
  };
  return {
    contractVersion: GRAPH_VERSION,
    appId: "onesignal-test",
    nodes: [binding, notification],
    edges: [{ kind: "uses-provider-profile", from: notification.id, to: binding.id }],
  };
}
