/** The application of the tests of groups, broadcasts, `cancel` and `removeUser`. */
import type { PushMember } from "../../packages/relkit/src/notifications/provider.types.ts";
import { PUSH_FILES } from "./notifications-push-app.ts";
import type { PushCall } from "./notifications-push-stub.ts";
import type { NotificationsServer } from "./notifications-server-fixture.ts";
import { routes } from "./notifications-server-app.ts";

const broadcast = (name: string, push: string) => `
import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

const WRITTEN = { en: "A new post", ar: "مقال جديد" } as const;

export const ${name} = defineNotification({
  input: s.object({ size: s.number().default(1) }),
  content: ({ size }, { locale }) => ({
    title: WRITTEN[locale as keyof typeof WRITTEN],
    body: "x".repeat(size),
  }),
  channels: { push: ${push} },
  broadcast: true,
});
`;

/** An application function with a loose input: what it passes on is what a test is about. */
const handler = (name: string, dependencies: string, body: string) => `
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const ${name} = defineFunction({
  input: s.object({
    given: s.unknown(),
    fail: s.boolean().default(false),
    until: s.string().optional(),
  }),
  output: s.object({ answer: s.unknown() }),
  dependencies: { ${dependencies} },
  handler: async ({ given, fail, until }, context) => {
    const answer = await run(given as never, context as never).catch((error: Error & { code?: string }) => ({
      refused: error.code?.startsWith("RELKIT_") ? error.code : error.message,
    }));
    // Its transaction stays open until the test answers.
    if (until !== undefined) await fetch(until);
    if (fail) throw new Error("The label printer is offline.");
    return { answer: answer ?? null };
  },
});

async function run(given: any, context: any): Promise<unknown> {
  ${body}
}
`;

/** The files: `PUSH_FILES`, two broadcasts, and a function for each thing only a handler does. */
export const GROUP_FILES = {
  ...PUSH_FILES,
  "src/services/orders/notifications/plain.notification.ts": `
import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const plain = defineNotification({
  input: s.object({}),
  content: () => ({ title: "Plain" }),
  channels: { push: { connection: "plain" } },
});
`,
  "src/services/orders/notifications/post.notification.ts": broadcast("post", "true"),
  "src/services/orders/notifications/campaign.notification.ts": broadcast(
    "campaign",
    '{ connection: "users" }',
  ),
  "src/services/orders/functions/change-group.function.ts": handler(
    "changeGroup",
    'functions: ["alerts.addToGroup", "alerts.removeFromGroup"]',
    "const { word, ...change } = given; return context.functions.alerts[word](change);",
  ),
  "src/services/orders/functions/remove-user.function.ts": handler(
    "removeUser",
    'functions: ["alerts.removeUser"]',
    "return context.functions.alerts.removeUser(given);",
  ),
  "src/services/orders/functions/announce.function.ts": handler(
    "announce",
    'notifications: ["orders"]',
    "const { name, ...options } = given; return context.notifications.orders[name].send(options);",
  ),
  "src/services/orders/functions/recall.function.ts": handler(
    "recall",
    'notifications: ["orders"]',
    "return context.notifications.orders[given.name].cancel(given.id);",
  ),
  "src/routes/groups/route.ts": routes('POST: "orders.changeGroup"'),
  "src/routes/accounts/route.ts": routes('POST: "orders.removeUser"'),
  "src/routes/announce/route.ts": routes('POST: "orders.announce"'),
  "src/routes/recall/route.ts": routes('POST: "orders.recall"'),
  "src/routes/push/identity/route.ts": routes('POST: "alerts.getPushIdentity"'),
  "src/routes/preferences/route.ts": routes('GET: "alerts.getPreferences"'),
  "src/routes/devices/[installationId]/route.ts": routes('DELETE: "alerts.unregisterDevice"'),
};

/** What a test does in the application. */
export function groupsClient(server: NotificationsServer, dialect: string) {
  const past = dialect === "sqlite" ? "0" : "'2026-01-01 00:00:00'";
  const present = () => {
    if (dialect === "sqlite") return Date.now();
    return dialect === "mysql" ? "utc_timestamp()" : "now()";
  };
  const act = async (path: string, given: object, fail = false, until?: string) => {
    const { status, body } = await server.request<{ answer?: unknown }>("ada", "POST", path, {
      given,
      fail,
      ...(until === undefined ? {} : { until }),
    });
    if (status !== (fail ? 500 : 200))
      throw new Error(`${path} answered ${status}:\n${server.output().slice(-3_000)}`);
    return body.answer as Record<string, any>;
  };
  const change =
    (word: string) =>
    (group: string, users: string | readonly string[], fail = false) =>
      act("/groups", { word, group, users }, fail);
  return {
    act,
    add: change("addToGroup"),
    remove: change("removeFromGroup"),
    register: async (user: string, token: string, installationId: string = crypto.randomUUID()) => {
      const { status } = await server.request(user, "POST", "/devices", {
        installationId,
        adapter: "beacon",
        platform: "web",
        address: { kind: "token", token },
      });
      if (status !== 200) throw new Error(server.output().slice(-3_000));
      return installationId;
    },
    unregister: (installationId: string) =>
      server.request(null, "DELETE", `/devices/${installationId}`),
    /** The calls of a group, or of a user, that have not ended. One that waits is due at once, so
     * that a test does not sit out the time between two tries. */
    waiting: async () => {
      await server.query(
        `update alerts_deliveries set next_at = ${past} where state = 'pending' and kind <> 'push' and next_at > ${present()}`,
      );
      const [row] = await server.query(
        "select count(*) as n from alerts_deliveries where state in ('pending', 'sending') and kind <> 'push'",
      );
      return Number(row!["n"]);
    },
    /** Makes the pushes that wait due at once, so that a test does not sit out their delay. */
    pushesDue: () =>
      server.query(
        `update alerts_deliveries set next_at = ${past} where state = 'pending' and kind = 'push'`,
      ),
  };
}

/** Who a call about a group is for: the token of a device, or the user. */
export const memberOf = (member: PushMember): string => {
  if (member.kind === "user") return member.userId;
  return member.address.kind === "token" ? member.address.token : member.address.fid;
};

/** The changes of one group a provider was asked for, as `join token`. */
export const changesOf = (calls: readonly PushCall[], group: string, entry = "default") =>
  calls.flatMap(({ change, entry: through }) =>
    change !== undefined && change.kind !== "forget" && change.group === group && through === entry
      ? [`${change.kind} ${memberOf(change.member)}`]
      : [],
  );
