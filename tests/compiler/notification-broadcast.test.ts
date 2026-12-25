/**
 * The rules `relkit check` has for a broadcast (design D22, Labs): it is push alone, no user's choice
 * holds it back, and the entry that sends it can send to an audience.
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
import { fcm } from "../../integrations/packages/fcm/src/index.ts";
import { notificationBroadcastDiagnostics } from "../../packages/cli/src/compiler/check-probes/notification-broadcast-checks.ts";
import { notificationOptionDiagnostics } from "../../packages/cli/src/compiler/check-probes/notification-option-checks.ts";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { defineNotification } from "../../packages/relkit/src/app/notifications.ts";

const pusher = (adapterId: string, abilities: object) =>
  defineProviderAdapter({
    integration: defineIntegrationReference("test-push"),
    capability: defineProviderCapability("push"),
    adapterId,
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: definePushBehavior({ targets: "user", ...abilities }),
  });
const application = defineApp({
  id: "broadcast-app",
  env: defineEnv({}),
  providers: {
    push: {
      default: pusher("wide", { audiences: { maxBytes: 1_500 } }),
      plain: pusher("narrow", {}),
    },
  },
});
const source = {
  file: "src/services/blog/notifications/new-post.notification.ts",
  line: 1,
  column: 1,
};

/** What the check says of a broadcast with these options. */
function found(options: object = {}, app: object = application) {
  const value = defineNotification({
    input: s.object({}),
    content: () => ({ title: "A new post" }),
    broadcast: true,
    ...options,
  } as never);
  const descriptors = [
    { kind: "app", id: "app", value: app, source },
    { kind: "notification", id: "blog.newPost", value, source },
  ] as never;
  return [
    ...notificationBroadcastDiagnostics(descriptors),
    ...notificationOptionDiagnostics(descriptors),
  ].map(({ code, message }) => `${code}: ${message}`);
}
const refused = (why: string) => [`RELKIT_NOTIFICATION_BROADCAST: blog.newPost ${why}`];

test("a broadcast with its input, its text and an entry with audiences passes", () => {
  expect(found()).toEqual([]);
  expect(found({ channels: { push: { ttl: "1 hour" } }, urgency: "passive" })).toEqual([]);
});

test("the smallest broadcast through fcm() compiles, with the inbox off and push on", () => {
  const { diagnostics, outputs } = normalizeCompilation({
    descriptors: [
      defineApp({
        id: "fcm-app",
        env: defineEnv({}),
        providers: { push: { default: fcm() } },
      }),
      defineNotification({
        id: "blog.newPost",
        input: s.object({}),
        content: () => ({ title: "A new post" }),
        broadcast: true,
      }),
    ],
    mode: "production",
    runtimeIntegrationPackages: [
      {
        integrationId: "fcm",
        packageName: "@relkit/fcm",
        packageVersion: "1.5.0",
        exportName: "./runtime",
        registrations: [{ capability: "push", adapterId: "fcm", protocolVersion: 1 }],
      },
    ],
  });
  expect(diagnostics).toEqual([]);
  const { nodes } = JSON.parse(outputs.graph) as { nodes: readonly { kind: string }[] };
  expect(nodes.filter(({ kind }) => kind === "notification")).toMatchObject([
    { id: "blog.newPost", broadcast: true, channels: ["push"] },
  ]);
});

test("an application without a push entry is not asked for audiences", () => {
  expect(found({}, defineApp({ id: "no-push", env: defineEnv({}) }))).toEqual([]);
});

test.each([
  [
    { channels: { inbox: true } },
    "is a broadcast and has its inbox on. A broadcast is push alone: RelKit does not know who it reaches.",
  ],
  [
    { preference: "optIn" },
    "is a broadcast and sets preference, and no user's choice applies to it.",
  ],
  [
    { preference: "required" },
    "is a broadcast and sets preference, and no user's choice applies to it.",
  ],
  [
    { channels: { push: { after: "2 minutes" } } },
    "is a broadcast and sets after on push. A broadcast is handed to the provider at once.",
  ],
  [
    { channels: { push: { unless: "seen" } } },
    "is a broadcast and sets unless on push, which reads an inbox that a broadcast does not have.",
  ],
  [{ channels: { push: false } }, "is a broadcast and has push off, so it reaches nobody."],
  [
    { channels: { push: { connection: "plain" } } },
    "is a broadcast, and providers.push.plain sends to no audience.",
  ],
] as const)("%j is refused once", (options, why) => {
  expect(found(options)).toEqual(refused(why));
});

test("a notification that is not a broadcast keeps its options", () => {
  const channels = {
    inbox: true,
    push: { after: "1 minute", unless: "seen", connection: "plain" },
  };
  expect(found({ broadcast: false, channels, preference: "required" })).toEqual([]);
});
