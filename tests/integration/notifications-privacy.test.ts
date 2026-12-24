/**
 * What RelKit records of a notification (Labs, design D19), read from everything `relkit dev` gives
 * the inspector, its traces, requests and log, and from what it prints. A trace says which notification was sent, on what channels
 * and to how many, and nothing says to whom, with what input or with what words, however the send
 * ended or the database refused it. That holds for a field named in `sensitiveFields` and for every
 * other one, since no part of a send's input is recorded.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { startRedis } from "../fixtures/services/containers.ts";
import { DIALECTS } from "./imported-service-dialects.ts";
import { routes } from "./notifications-server-app.ts";
import {
  notificationsDevServer,
  type NotificationsServer,
} from "./notifications-server-fixture.ts";

/** Words that only a user, an input or a text holds. None may be recorded. */
const PRIVATE = {
  user: "user-of-the-parcel",
  input: "input-parcel-reference",
  sensitive: "sensitive-courier-phone",
  title: "title-your-parcel",
  body: "body-behind-the-door",
  url: "url-parcel-page",
  image: "image-door-photo",
  data: "data-door-code",
  key: "key-of-this-send",
  thrown: "thrown-by-content",
};

const FILES = {
  // The most RelKit records: this mode keeps what a function receives and returns.
  "relkit.config.ts": `import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  id: "notifications-app",
  env: defineEnv({}),
  database: { default: sqlite() },
  inspector: { enabled: true },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
});
`,
  "src/services/orders/notifications/parcel.notification.ts": `
import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const parcel = defineNotification({
  input: s.object({ reference: s.string(), phone: s.string(), broken: s.string().optional() }),
  content: ({ reference, phone, broken }) => {
    if (broken === "throw") throw new Error("${PRIVATE.thrown} " + reference);
    return {
      title: "${PRIVATE.title} " + reference,
      body: "${PRIVATE.body} " + phone,
      url: broken === "url" ? "javascript:${PRIVATE.url}" : "/${PRIVATE.url}",
      imageUrl: "https://example.com/${PRIVATE.image}",
      data: { code: "${PRIVATE.data}" },
    };
  },
  channels: { push: true },
  sensitiveFields: ["phone"],
});
`,
  "src/services/orders/functions/tell.function.ts": `
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

/** Its own input says only how the send ends, for an application's input is recorded. */
export const tell = defineFunction({
  input: s.object({ how: s.string() }),
  output: s.object({ sent: s.boolean() }),
  dependencies: { notifications: ["orders.parcel"] },
  handler: async ({ how }, context) => {
    const { parcel } = context.notifications.orders;
    const broken = how === "throw" || how === "url" ? how : undefined;
    const input = {
      reference: how === "input" ? (42 as never) : "${PRIVATE.input}",
      phone: "${PRIVATE.sensitive}",
      ...(broken === undefined ? {} : { broken }),
    };
    const to = how === "users" ? ["${PRIVATE.user}", ""] : "${PRIVATE.user}";
    // Only "repeated" repeats a key, that of "stored".
    const idempotencyKey = "${PRIVATE.key}" + (how === "repeated" ? "stored" : how);
    await parcel.send({ to, input, idempotencyKey });
    if (how === "rollback") throw new Error("The label printer is offline.");
    return { sent: true };
  },
});
`,
  "src/routes/tell/route.ts": routes('POST: "orders.tell"'),
};

/** The same application with the live inbox, whose events are recorded as well. */
const LIVE_FILES = {
  ...FILES,
  "relkit.config.ts": FILES["relkit.config.ts"]
    .replace("\n\nexport", '\nimport { redis } from "@relkit/redis";\n\nexport')
    .replace("  inspector:", "  cache: { default: redis() },\n  inspector:"),
  "src/services/alerts/service.ts": `import { defineNotificationsService } from "relkit/notifications";

export const alerts = defineNotificationsService();
`,
};

const external = process.env.REDIS_URL;
const enabled = process.env.RELKIT_TEST_DOCKER === "1" || external !== undefined;

/** Everything the inspector collects, and everything printed. */
async function recorded(server: NotificationsServer): Promise<string> {
  const connections = join(server.root, ".relkit/connections");
  const [file] = await readdir(connections);
  const { endpoint, token, projectId, sessionId } = JSON.parse(
    await readFile(join(connections, file!), "utf8"),
  ) as Record<string, string>;
  const pages: string[] = [];
  for (let after = 0; ;) {
    const page = await fetch(`${endpoint}/_relkit/bridge/v1/records?after=${after}`, {
      headers: {
        authorization: `Bearer ${token}`,
        "x-relkit-project-id": projectId!,
        "x-relkit-session-id": sessionId!,
      },
    });
    const text = await page.text();
    const { records } = JSON.parse(text) as { readonly records: readonly { sequence: number }[] };
    if (records.length === 0) return [...pages, server.output()].join("\n");
    pages.push(text);
    after = records.at(-1)!.sequence;
  }
}

/** What was recorded, once it has each of the words. */
async function recordedWith(server: NotificationsServer, ...words: string[]): Promise<string> {
  let text = "";
  for (let attempt = 0; attempt < 100; attempt += 1) {
    text = await recorded(server);
    if (words.every((word) => text.includes(word))) break;
    await Bun.sleep(100);
  }
  for (const word of words) expect(text).toContain(word);
  return text;
}

/** The private words in a text, by what they are. */
const leaksIn = (text: string) =>
  Object.entries(PRIVATE)
    .filter(([, word]) => text.includes(word))
    .map(([what]) => what);

describe.each([
  { name: "without the live inbox", live: false },
  { name: "with the live inbox", live: true },
])("what is recorded $name", ({ live }) => {
  describe.if(!live || enabled)("under relkit dev", () => {
    let redis = { url: external ?? "", stop: () => {} };
    let server: NotificationsServer;
    beforeAll(async () => {
      if (live && external === undefined) redis = startRedis();
      const options = live
        ? { files: LIVE_FILES, env: { REDIS_URL: redis.url } }
        : { files: FILES };
      server = await notificationsDevServer(DIALECTS[0]!, options);
    }, 300_000);
    afterAll(async () => {
      await server?.stop();
      redis.stop();
    });
    const tell = (how: string) => server.request(null, "POST", "/tell", { how });
    const user = PRIVATE.user;

    test("nothing tells who was told what", async () => {
      const follower = live
        ? await server.subscribe(user, "alerts.inbox", { userId: user })
        : undefined;
      const statuses: Record<string, number> = {};
      for (const how of ["stored", "repeated", "rollback", "throw", "url", "input", "users"])
        statuses[how] = (await tell(how)).status;
      expect(statuses).toMatchObject({ stored: 200, repeated: 200, rollback: 500, throw: 500 });
      expect(Object.values(statuses).slice(3)).not.toContain(200);

      const inbox = await server.request(user, "GET", "/inbox");
      expect(JSON.stringify(inbox.body)).toContain(PRIVATE.title);
      expect((await server.request(user, "POST", "/seen", {})).status).toBe(200);
      expect((await server.request(user, "GET", "/summary")).body).toMatchObject({ userId: user });

      // The controls: payloads are recorded, and the traces are here with what they may say.
      const text = await recordedWith(
        server,
        "alerts.getSummary",
        '"how":"rollback"',
        "relkit.notification.send",
        '"relkit.notification.id":"orders.parcel"',
        '"relkit.notification.channels":"inbox,push"',
        '"relkit.notification.recipients":1',
        '"relkit.notification.duplicates":1',
        "RELKIT_NOTIFICATION_CONTENT",
        "RELKIT_NOTIFICATION_RECIPIENTS",
        ...(live ? ["to alerts.inbox was sent", "to alerts.inbox was dropped"] : []),
      );
      if (follower !== undefined) {
        expect(JSON.stringify(follower.events)).toContain(PRIVATE.title);
        follower.close();
      }
      expect(leaksIn(text)).toEqual([]);
    }, 60_000);

    test("a statement the database refuses tells no more", async () => {
      // A driver's message quotes values, as MySQL's "Duplicate entry" does.
      await server.query(`create trigger refuse_items before insert on alerts_items
        begin select raise(abort, 'Duplicate entry ${PRIVATE.user}-${PRIVATE.key}'); end`);
      expect((await tell("refused")).status).toBe(500);
      expect(leaksIn(await recordedWith(server, '"how":"refused"', "RELKIT_DB_"))).toEqual([]);
    }, 60_000);
  });
});
