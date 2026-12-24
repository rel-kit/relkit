/**
 * Which `providers.push` entry a push uses (design D2, Labs): the one it names, else `default`, else
 * the only one. Without an entry only the production check fails. A provider field RelKit sets is
 * refused.
 */
import { expect, test } from "bun:test";
import { defineEnv } from "relkit/config";
import { definePushBehavior } from "relkit/notifications/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";
import { s } from "relkit/schema";
import { notificationProviderDiagnostics } from "../../packages/cli/src/compiler/check-probes/notification-provider-checks.ts";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { defineNotification } from "../../packages/relkit/src/app/notifications.ts";

const shipped = (push: object | boolean = true, id = "orders.shipped") =>
  defineNotification({
    id,
    input: s.object({ orderId: s.string() }),
    content: () => ({ title: "Shipped" }),
    channels: { push: push as never },
  });

const pusher = () =>
  defineProviderAdapter({
    integration: defineIntegrationReference("test-push"),
    capability: defineProviderCapability("push"),
    adapterId: "test-push",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: definePushBehavior({
      targets: "device",
      addresses: ["token"],
      ownedFields: ["token", "topic"],
    }),
  });

const application = (push?: Readonly<Record<string, ReturnType<typeof pusher>>>) =>
  defineApp({ id: "push-app", env: defineEnv({}), ...(push && { providers: { push } }) });

function compile(descriptors: readonly unknown[], mode?: "development" | "production") {
  return normalizeCompilation({
    descriptors,
    ...(mode === undefined ? {} : { mode }),
    runtimeIntegrationPackages: [
      {
        integrationId: "test-push",
        packageName: "@relkit/test-push",
        packageVersion: "0.1.0",
        exportName: "./runtime",
        registrations: [{ capability: "push", adapterId: "test-push", protocolVersion: 1 }],
      },
    ],
  });
}

const found = (result: ReturnType<typeof compile>) =>
  result.diagnostics.map(({ code, message }) => `${code}: ${message}`);

/** The push entries the notification has an edge to. */
function entriesOf(result: ReturnType<typeof compile>): readonly string[] {
  const { edges } = JSON.parse(result.outputs.graph) as {
    readonly edges: readonly { readonly kind: string; readonly to: string }[];
  };
  return edges.filter(({ kind }) => kind === "uses-provider-profile").map(({ to }) => to);
}

test("a push uses the only entry, or the one keyed default", () => {
  const only = compile([application({ main: pusher() }), shipped()], "production");
  expect(found(only)).toEqual([]);
  expect(entriesOf(only)).toEqual(["provider.push.main"]);

  const several = application({ default: pusher(), marketing: pusher() });
  expect(entriesOf(compile([several, shipped()]))).toEqual(["provider.push.default"]);
  const named = compile([several, shipped({ connection: "marketing" })]);
  expect(entriesOf(named)).toEqual(["provider.push.marketing"]);
});

test("the earlier flat map holds a push entry too", () => {
  const flat = defineApp({ id: "flat", env: defineEnv({}), providers: { push: pusher() } });
  const result = compile([flat, shipped()], "production");
  expect(result.diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
  expect(entriesOf(result)).toEqual(["provider.push.push"]);
});

test("two entries and no choice fail and list both", () => {
  const two = application({ marketing: pusher(), orders: pusher() });
  expect(found(compile([two, shipped()]))).toEqual([
    'RELKIT_CONNECTION_REQUIRED: notification "orders.shipped" needs a connection: "marketing", "orders" can serve it, and none is keyed "default". Name one with connection.',
  ]);
  expect(found(compile([two, shipped({ connection: "orders" })]))).toEqual([]);
  expect(found(compile([two, shipped({ connection: "news" })]))).toEqual([
    expect.stringContaining('No entry "news" serves push; use one of "marketing", "orders".'),
  ]);
});

test("a push without an entry fails only the production check, and an inbox needs none", () => {
  expect(found(compile([application(), shipped()], "development"))).toEqual([]);
  expect(found(compile([application(), shipped(false)], "production"))).toEqual([]);
  expect(found(compile([application(), shipped()], "production"))).toEqual([
    'RELKIT_APP_STORE_REQUIRED: notification "orders.shipped" needs a push service in providers.push to send outside development. Add providers: { push: { default: fcm() } } to defineApp, or turn push off in its channels.',
  ]);
});

test("a provider field RelKit sets is refused, and a function waits for the send", () => {
  const source = {
    file: "src/services/orders/notifications/shipped.notification.ts",
    line: 1,
    column: 1,
  };
  const diagnosticsOf = (provider: unknown) =>
    notificationProviderDiagnostics([
      { kind: "app", id: "app", value: application({ main: pusher() }), source },
      { kind: "notification", id: "orders.shipped", value: shipped({ provider }), source },
    ] as never).map(({ code, message }) => `${code}: ${message}`);

  expect(diagnosticsOf({ android: {}, topic: "news" })).toEqual([
    "RELKIT_NOTIFICATION_PROVIDER_OPTION: orders.shipped writes topic in channels.push.provider, and RelKit sets that field of providers.push.main.",
  ]);
  expect(diagnosticsOf({ android: {} })).toEqual([]);
  expect(diagnosticsOf(() => ({ topic: "news" }))).toEqual([]);
});
