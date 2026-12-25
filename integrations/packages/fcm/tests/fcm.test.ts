/** `fcm()` as an application writes it: its options, what it declares and how it starts. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { GRAPH_VERSION } from "relkit/contracts";
import type { ApplicationGraph, NotificationNode, ProviderBindingNode } from "relkit/graph";
import { createProviderRegistry } from "relkit/engine";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { fcm, fcmBehavior, type FcmAudience, type FcmFields } from "../src/index.js";
import { runtimeIntegration } from "../src/runtime/index.js";
import { startFcmStub, type FcmStub } from "./fcm-stub.js";

let stub: FcmStub;
beforeAll(async () => {
  stub = await startFcmStub();
});
afterAll(() => stub.stop());

test("it declares devices, audiences and groups, and the runtime registers the same adapter", () => {
  const descriptor = fcm();
  const [registration] = runtimeIntegration.registrations;

  expect(fcmBehavior).toEqual({
    targets: "device",
    addresses: ["token", "fid"],
    ownedFields: ["name", "token", "fid", "topic", "condition"],
    audiences: { maxBytes: 1_500 },
    groups: true,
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
        default: fcm({ appUrl: "https://shop.example", groupPrefix: "prod_" }),
        staff: fcm({
          projectId: "staff",
          clientEmail: envVar.string("STAFF_EMAIL"),
          privateKey: envVar.secret("STAFF_KEY"),
          timeout: 15_000,
          validateOnly: true,
          groupPrefix: "",
        }),
      },
    },
  });

  expect(app).toBeDefined();
});

test.each([
  [{ apiKey: "x" }, 'Unknown FCM option "apiKey"'],
  [{ projectId: "" }, "FCM projectId must be"],
  [{ projectId: "a/b" }, "FCM projectId must be"],
  [{ clientEmail: 1 }, "FCM clientEmail must be"],
  [{ privateKey: "a key in the source" }, "FCM privateKey must be a secret binding"],
  [{ appUrl: "/orders" }, "FCM appUrl must be"],
  [{ appUrl: "ftp://shop.example" }, "FCM appUrl must be"],
  [{ timeout: 0 }, "FCM timeout must be"],
  [{ timeout: 2_147_483_648 }, "from 1 to 2147483647"],
  [{ validateOnly: "yes" }, "FCM validateOnly must be"],
  [{ groupPrefix: "a b" }, "FCM groupPrefix may hold"],
  [null, "FCM options must be an object"],
])("the options %j are refused", (options, says) => {
  expect(() => fcm(options as never)).toThrow(says);
});

test("the types take FCM's own fields and refuse the receiver", () => {
  const fields: FcmFields = {
    android: { notification: { channel_id: "orders", visibility: "PUBLIC" } },
    apns: { payload: { aps: { badge: 1 } } },
    webpush: { notification: { icon: "/icons/order.png" } },
    raw: { a_newer_field: true },
  };
  // @ts-expect-error the receiver is RelKit's to set
  const receiver: FcmFields = { topic: "news" };
  // @ts-expect-error FCM takes one way of targeting
  const both: FcmAudience = { topic: "news", condition: "'news' in topics" };

  expect([fields, receiver, both]).toHaveLength(3);
});

describe("startup", () => {
  const values = () => ({
    FCM_PROJECT_ID: stub.account.projectId,
    FCM_CLIENT_EMAIL: stub.account.clientEmail,
    FCM_PRIVATE_KEY: stub.account.privateKey.replaceAll("\n", "\\n"),
  });
  const start = (bindingValues: Readonly<Record<string, string>>) =>
    createProviderRegistry({
      generationId: "generation.fcm",
      graph: graph(),
      runtimeIntegrationModules: [
        {
          packageName: "@relkit/fcm",
          packageVersion: "0.0.0",
          exportName: "./runtime",
          module: { runtimeIntegration },
        },
      ],
      bindingValues,
    });

  test("a key with \\n in it starts", async () => {
    const registry = await start(values());

    expect(registry.resolve("push", "default").value).toHaveProperty("send");
    await registry.release();
  });

  test("a key that cannot be read fails, naming the variable and never the value", async () => {
    const error: unknown = await start({
      ...values(),
      FCM_PRIVATE_KEY: "synthetic-broken-key",
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "RELKIT_PROVIDER_CONFIGURATION_INVALID" });
    expect(String(error)).toContain("FCM_PRIVATE_KEY");
    expect(String(error)).not.toContain("synthetic-broken-key");
  });
});

/** The graph of an application whose one notification sends through the entry. */
function graph(): ApplicationGraph {
  const source = { file: "src/app.ts", line: 1, column: 1 } as const;
  const { behavior, connectionContract, variables = {} } = fcm();
  const binding: ProviderBindingNode = {
    kind: "provider",
    id: "provider.push.default",
    source,
    capability: "push",
    profile: "default",
    adapter: {
      integrationId: "fcm",
      adapterId: "fcm",
      protocolVersion: 1,
      behavior: behavior.value,
      connectionContract: connectionContract.fields,
      connection: {},
      features: [],
    },
    providerSource: { kind: "connected" },
    namedValues: Object.entries(variables).map(([field, { name, type }]) => ({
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
    appId: "fcm-test",
    nodes: [binding, notification],
    edges: [{ kind: "uses-provider-profile", from: notification.id, to: binding.id }],
  };
}
