/**
 * What reaches a user in a built server (Labs, design D5 to D10 and D23), on SQLite and, with
 * `RELKIT_TEST_POSTGRES_URL` and `RELKIT_TEST_MYSQL_URL`, on Postgres and MySQL: each user's own
 * choices, a push nobody saw in the inbox, a device whose session has ended, an event that is delivered
 * twice, and a group as the provider holds it after a sign-out and after a repair.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DIALECTS, MYSQL } from "./imported-service-dialects.ts";
import { changesOf, groupsClient, memberOf } from "./notifications-groups-app.ts";
import { eventually, startPushStub, type PushStub } from "./notifications-push-stub.ts";
import { ENDED_SESSIONS, REACH_FILES, REDELIVERED_FILES } from "./notifications-reach-app.ts";
import { notificationsServer, type NotificationsServer } from "./notifications-server-fixture.ts";

setDefaultTimeout(60_000);

const accept = () => ({ status: "accepted" });
const PLACED = { placed: "2026-12-24" };

for (const dialect of [...DIALECTS, ...MYSQL]) {
  describe(dialect.name, () => {
    let stub: PushStub;
    let server: NotificationsServer;
    let app: ReturnType<typeof groupsClient>;
    let ended: string;
    beforeAll(async () => {
      stub = startPushStub();
      ended = await mkdtemp(join(tmpdir(), "relkit-ended-sessions-"));
      const env = { ...stub.env, [ENDED_SESSIONS]: ended };
      const files =
        dialect.name === "postgres" ? { ...REACH_FILES, ...REDELIVERED_FILES } : REACH_FILES;
      server = await notificationsServer(dialect, { files, env });
      app = groupsClient(server, dialect.name);
    }, 300_000);
    afterAll(async () => {
      await server?.stop();
      stub?.stop();
      if (ended !== undefined) await rm(ended, { recursive: true, force: true });
    });

    const send = (name: string, to: string | readonly string[], input: object = PLACED) =>
      app.act("/announce", { name, to, input });
    const turnOff = async (user: string, notification: string, channel: string) => {
      const choice = { notification, channel, enabled: false };
      expect((await server.request(user, "POST", "/preference", choice)).status).toBe(200);
    };
    const itemsOf = (user: string) =>
      server.query(`select title, body, archived_at from alerts_items where user_id = '${user}'`);
    const pushesOf = (user: string) =>
      server.query(
        `select state from alerts_deliveries where user_id = '${user}' and kind = 'push'`,
      );
    const settled = () => eventually(app.waiting, (count) => count === 0, 25);
    /** The pushes the provider got, without the calls about groups. */
    const pushed = () => stub.calls.filter(({ message }) => message !== undefined);

    test("a list answers for each user, and one of them turned the inbox off", async () => {
      await turnOff("driver", "orders.arrived", "inbox");
      const receipts = await send("arrived", ["requester", "driver"]);
      expect(receipts).toMatchObject([
        { channels: { inbox: "stored" } },
        { channels: { inbox: "off" } },
      ]);
      expect(await itemsOf("requester")).toHaveLength(1);
    });

    test("a push turned off for one notification leaves the service's others on", async () => {
      stub.answerWith(accept);
      await app.register("ada", "ada-1");
      await turnOff("ada", "orders.arrived", "push");
      expect(await send("arrived", "ada")).toMatchObject({ channels: { push: "off" } });
      expect(await send("herald", "ada")).toMatchObject({ channels: { push: "queued" } });
      await eventually(pushed, (calls) => calls.length === 1);
      expect(pushed()).toMatchObject([{ message: { notification: "orders.herald" } }]);
      expect(await pushesOf("ada")).toHaveLength(1);
    });

    test("a declared error after a send leaves no row and no push", async () => {
      stub.answerWith(accept);
      await app.register("ben", "ben-1");
      const label = (refuse: boolean) =>
        server.request("ada", "POST", "/label", { to: "ben", refuse });
      const refused = await label(true);
      expect(refused.status, JSON.stringify(refused.body)).toBe(409);
      expect([await itemsOf("ben"), await pushesOf("ben")]).toEqual([[], []]);
      // The control: the same call stores both when it does not fail.
      expect((await label(false)).status).toBe(200);
      expect(await itemsOf("ben")).toHaveLength(1);
      await eventually(
        () => pushesOf("ben"),
        ([push]) => push?.["state"] === "sent",
      );
    });

    test("a push that waits leaves when nobody opened the inbox, and not when someone did", async () => {
      stub.answerWith(accept);
      await send("unseen", ["away", "reader"], {});
      expect((await server.request("reader", "POST", "/seen", {})).status).toBe(200);
      expect(await pushesOf("away")).toEqual([{ state: "pending" }]);
      await app.pushesDue();
      await eventually(
        async () => [...(await pushesOf("away")), ...(await pushesOf("reader"))],
        ([away, reader]) => away?.["state"] === "sent" && reader?.["state"] === "skipped",
      );
      expect(pushed().map(({ target }) => target.userId)).toEqual(["away"]);
    });

    test("a provider's own template goes out, and the inbox keeps the text of content", async () => {
      stub.answerWith(accept);
      await send("templated", "cleo", {});
      await eventually(pushed, (calls) => calls.length === 1);
      expect(pushed()).toMatchObject([{ message: { provider: { template_id: "tpl_27" } } }]);
      expect(await itemsOf("cleo")).toMatchObject([
        { title: "Parcel 27", body: "It left at noon." },
      ]);
    });

    test("a session that ended without a sign-out keeps its device, which is still pushed", async () => {
      await app.register("dan", "dan-1");
      expect((await server.request("dan", "GET", "/summary")).status).toBe(200);
      await writeFile(join(ended, "dan"), "");
      expect((await server.request("dan", "GET", "/summary")).status).toBe(401);

      stub.answerWith(accept);
      await send("arrived", "dan");
      await eventually(pushed, (calls) => calls.length === 1);
      expect(pushed()).toMatchObject([{ target: { address: { token: "dan-1" } } }]);
    });

    test("an application that serves no archive route has no way to archive", async () => {
      await send("quiet", "eve");
      const { items } = (await server.request<{ items: { id: string }[] }>("eve", "GET", "/inbox"))
        .body;
      const answer = await server.request("eve", "POST", "/archive", { ids: [items[0]!.id] });
      expect(answer.status).toBe(404);
      const graph = await readFile(
        join(server.root, ".relkit/build/application.graph.json"),
        "utf8",
      );
      const { nodes } = JSON.parse(graph) as { nodes: readonly { kind: string }[] };
      const triggers = JSON.stringify(nodes.filter(({ kind }) => kind === "trigger"));
      expect(triggers).toContain("alerts.markSeen");
      expect(triggers).not.toContain("alerts.archive");
      expect(await itemsOf("eve")).toMatchObject([{ archived_at: null }]);
    });

    test("a push to a group does not reach a device that signed out", async () => {
      // The provider holds the group, and a push to it reaches who is in it at that moment.
      const held = new Set<string>();
      const reached: string[][] = [];
      stub.answerWith(({ change, entry, message }) => {
        if (entry !== "default") return accept();
        if (change?.kind === "join") held.add(memberOf(change.member));
        if (change?.kind === "leave") held.delete(memberOf(change.member));
        if (message !== undefined) reached.push([...held].sort());
        return accept();
      });
      const broadcast = async (count: number) => {
        await app.act("/announce", { name: "post", input: {}, to: { group: "crew" } });
        await eventually(
          () => reached.length,
          (made) => made === count,
        );
      };
      await app.register("finn", "finn-kept");
      const signedOut = await app.register("finn", "finn-signed-out");
      await app.add("crew", "finn");
      await settled();
      await broadcast(1);
      expect((await app.unregister(signedOut)).status).toBe(200);
      await settled();
      await broadcast(2);
      expect(reached).toEqual([["finn-kept", "finn-signed-out"], ["finn-kept"]]);
    });

    test("a user who is added again joins again, which repairs a tag the provider lost", async () => {
      stub.answerWith(accept);
      await app.add("depot", "gwen");
      await settled();
      expect(changesOf(stub.calls, "depot", "users")).toEqual(["join gwen"]);

      // The provider lost the tag, and nothing told RelKit.
      stub.answerWith(accept);
      await app.add("depot", "gwen");
      await settled();
      expect(changesOf(stub.calls, "depot", "users")).toEqual(["join gwen"]);
      const joins = await server.query(
        `select state from alerts_deliveries where kind = 'join' and connection = 'users' and state <> 'skipped'`,
      );
      expect(new Set(joins.map(({ state }) => state))).toEqual(new Set(["sent"]));
    });

    // Only Postgres stores an event, and so delivers one again.
    test.if(dialect.name === "postgres")("an event delivered twice tells a user once", async () => {
      stub.answerWith(accept);
      const left = await server.request("ada", "POST", "/leave", { orderId: "ord_27" });
      expect(left.status).toBe(200);
      await eventually(
        () => itemsOf("second-run"),
        (rows) => rows.length === 1,
      );
      // The first run ended with its send kept.
      expect(await itemsOf("first-run")).toHaveLength(1);
      for (const user of ["fay", "gus"]) {
        expect(await itemsOf(user)).toHaveLength(1);
        expect(await pushesOf(user)).toHaveLength(1);
      }
      await eventually(pushed, (calls) => calls.length === 2);
    });
  });
}
