/**
 * Groups and broadcasts in a built server (Labs, design D22 and D23), on SQLite and, with
 * `RELKIT_TEST_POSTGRES_URL` and `RELKIT_TEST_MYSQL_URL`, on Postgres and MySQL: what a provider holds
 * of a group ends as the tables have it, also when users, devices and two workers change it at once.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { DIALECTS, MYSQL } from "./imported-service-dialects.ts";
import { changesOf, GROUP_FILES, groupsClient, memberOf } from "./notifications-groups-app.ts";
import { removalCases } from "./notifications-removal-cases.ts";
import { eventually, startPushStub, type PushStub } from "./notifications-push-stub.ts";
import {
  notificationsServer,
  startBuilt,
  type NotificationsServer,
} from "./notifications-server-fixture.ts";

// A call that has to wait for another one is looked at again after a second or two.
setDefaultTimeout(60_000);

const accept = () => ({ status: "accepted" });

/** An address that a handler waits for, which holds its transaction open. */
function holdOpen() {
  const reached = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: async () => {
      reached.resolve();
      await released.promise;
      return new Response();
    },
  });
  return {
    url: server.url.href,
    reached: reached.promise,
    release: () => {
      released.resolve();
      void server.stop();
    },
  };
}

for (const dialect of [...DIALECTS, ...MYSQL]) {
  describe(dialect.name, () => {
    let stub: PushStub;
    let server: NotificationsServer;
    let app: ReturnType<typeof groupsClient>;
    beforeAll(async () => {
      stub = startPushStub();
      server = await notificationsServer(dialect, { files: GROUP_FILES, env: stub.env });
      app = groupsClient(server, dialect.name);
    }, 300_000);
    afterAll(async () => {
      await server?.stop();
      stub?.stop();
    });

    const settled = () => eventually(app.waiting, (count) => count === 0, 60);
    const members = (group: string) =>
      server.query(
        `select user_id from alerts_memberships where group_name = '${group}' order by user_id`,
      );
    const calls = (group: string, entry?: string) => changesOf(stub.calls, group, entry).sort();

    test("each device of a user joins, and a second add leaves one membership", async () => {
      stub.answerWith(accept);
      await app.register("ben", "ben-1");
      await app.register("ben", "ben-2");
      await settled();
      expect(await app.add("depot", "ben")).toEqual({});
      await settled();
      expect(calls("depot")).toEqual(["join ben-1", "join ben-2"]);
      // A provider that holds the devices gets the user once, and one without groups nothing.
      expect(calls("depot", "users")).toEqual(["join ben"]);
      expect(calls("depot", "plain")).toEqual([]);
      expect(JSON.stringify(stub.calls)).not.toContain("addressHash");

      await app.add("depot", ["ben", "ben"]);
      await settled();
      expect(await members("depot")).toEqual([{ user_id: "ben" }]);
    });

    test("a device leaves with its address, its user and its row", async () => {
      await app.add("shift", ["cleo", "dan"]);
      const installation = await app.register("cleo", "cleo-1");
      await settled();
      stub.answerWith(accept);
      await app.register("cleo", "cleo-2", installation);
      await settled();
      expect(calls("shift")).toEqual(["join cleo-2", "leave cleo-1"]);

      // The same browser with the next user, who is in the group too: nothing may take it out.
      stub.answerWith(accept);
      await app.register("dan", "cleo-2", installation);
      await settled();
      expect(calls("shift")).toEqual(["join cleo-2"]);

      stub.answerWith(accept);
      await app.unregister(installation);
      await settled();
      expect(calls("shift")).toEqual(["leave cleo-2"]);
      // One that is seen again joins nothing again.
      await app.add("shift", "eve");
      await settled();
      stub.answerWith(accept);
      await app.register("eve", "eve-1", installation);
      await settled();
      expect(calls("shift")).toEqual(["join eve-1"]);
      stub.answerWith(accept);
      await app.register("eve", "eve-1", installation);
      await settled();
      expect(calls("shift")).toEqual([]);
    });

    test("a caller that fails leaves no membership and no call", async () => {
      stub.answerWith(accept);
      await app.register("finn", "finn-1");
      await settled();
      await app.add("rolled-back", "finn", true);
      expect(await members("rolled-back")).toEqual([]);
      await app.add("rolled-back", "finn");
      await app.remove("rolled-back", "finn", true);
      await settled();
      expect(calls("rolled-back")).toEqual(["join finn-1"]);
      expect(await members("rolled-back")).toHaveLength(1);
    });

    test("a name or a list that cannot be used is refused, and nothing is stored", async () => {
      const crowd = Array.from({ length: 501 }, (_, index) => `crowd-${index}`);
      for (const [group, users, problem] of [
        ["depot/cairo", "ada", "name"],
        ["", "ada", "name"],
        ["..", "ada", "name"],
        ["crowd", crowd, "501 users"],
        ["crowd", [], "0 users"],
        ["crowd", ["ada", ""], "a user without an ID"],
      ] as const) {
        const { refused } = await app.add(group, users);
        expect(refused).toContain("RELKIT_NOTIFICATION_GROUP");
        expect(refused).toContain(problem);
        expect(refused).not.toContain("cairo");
      }
      expect(await members("crowd")).toEqual([]);

      await app.add("crowd", crowd.slice(1));
      expect(await members("crowd")).toHaveLength(500);
      await app.remove("crowd", crowd.slice(1));
      expect(await members("crowd")).toEqual([]);
      // Their thousand calls are no part of this case.
      await server.query("delete from alerts_deliveries where user_id like 'crowd-%'");
      await settled();
    });

    test("a call that is refused is logged with its group, and no address and no user", async () => {
      await app.register("gwen", "gwen-secret-address");
      stub.answerWith(({ change }) => ({
        status: "refused",
        scope: "message",
        reason: `No permission for ${JSON.stringify(change)}`,
      }));
      await app.add("refused", "gwen");
      await settled();
      const lines = await eventually(
        () =>
          server
            .output()
            .split("\n")
            .filter((line) => line.includes("RELKIT_NOTIFICATION_SYNC_FAILED")),
        (found) => found.length > 0,
      );
      expect(lines.join("\n")).toContain("A join of the group refused did not reach the provider");
      expect(server.output()).not.toContain("gwen");
      const rows = await server.query(
        "select target, last_error from alerts_deliveries where state = 'failed'",
      );
      expect(JSON.stringify(rows)).not.toContain("gwen");
    });

    test("what the provider holds ends as the tables have it, whatever happens at once", async () => {
      // What a provider holds, by what it accepted and in that order. Half of the calls fail once.
      const held = new Set<string>();
      const failed = new Set<string>();
      stub.answerWith(async ({ change, entry, idempotencyKey }) => {
        await Bun.sleep(Math.random() * 20);
        if (change === undefined || change.kind === "forget") return accept();
        const key = `${entry} ${change.group} ${memberOf(change.member)}`;
        if (change.kind === "join") held.add(key);
        else held.delete(key);
        // The provider made the change and its answer was lost.
        if (Math.random() < 0.3 && !failed.has(idempotencyKey)) {
          failed.add(idempotencyKey);
          return { status: "retry", reason: "503" };
        }
        return accept();
      });
      const second =
        dialect.name === "sqlite" ? undefined : await startBuilt(server.root, server.environment);
      try {
        const users = ["race-1", "race-2", "race-3"];
        const installations = users.map(() => crypto.randomUUID());
        const pick = (count: number) => Math.floor(Math.random() * count);
        for (let round = 0; round < 5; round += 1)
          await Promise.all(
            Array.from({ length: 6 }, async (_, index) => {
              const user = users[pick(3)]!;
              const installation = installations[pick(3)]!;
              const group = `race-${pick(2)}`;
              if (index < 2) await app.add(group, user);
              else if (index < 4) await app.remove(group, user);
              else if (index === 4)
                await app.register(user, `address-${pick(4)}`, installation).catch(retryOnMySql);
              else if (pick(3) === 0) await app.unregister(installation);
            }),
          );
        await settled();

        const memberships = await server.query(
          "select user_id, group_name from alerts_memberships where group_name like 'race-%'",
        );
        const devices = await server.query(
          "select user_id, address from alerts_devices where user_id like 'race-%'",
        );
        const expected = memberships.flatMap(({ user_id, group_name }) => [
          `users ${group_name} ${user_id}`,
          ...devices
            .filter((device) => device["user_id"] === user_id)
            .map(({ address }) => `default ${group_name} ${address}`),
        ]);
        expect([...held].sort()).toEqual(expected.sort());
      } finally {
        await second?.stop();
      }
    }, 180_000);

    /** From three claims of one device at once on, MySQL can undo a request in a deadlock. */
    const retryOnMySql = (cause: unknown) => {
      if (dialect.name !== "mysql") throw cause;
    };

    // MySQL holds back the registration until the removal has ended, and SQLite has one writer.
    test.if(dialect.name === "postgres").each([
      ["/groups", { word: "removeFromGroup", group: "handover-1", users: "quin-1" }],
      ["/accounts", { userId: "quin-2" }],
    ] as const)(
      "a browser that registers while its user is removed, by %s, takes no group to the next user",
      async (path, removal) => {
        const number = path === "/groups" ? 1 : 2;
        const [group, token] = [`handover-${number}`, `quin-browser-${number}`];
        await app.add(group, `quin-${number}`);
        await settled();
        stub.answerWith(accept);
        // The worker reaches each leave late, as after a pause of the connection.
        await server.query(`
          create function later() returns trigger language plpgsql as
            'begin new.next_at := now() + interval ''1 hour''; return new; end';
          create trigger later before insert on alerts_deliveries
            for each row when (new.kind = 'leave') execute function later();
        `);
        const removing = holdOpen();
        const removed = app.act(path, removal, false, removing.url);
        try {
          await removing.reached;
          const installation = await app.register(`quin-${number}`, token);
          await eventually(
            () => calls(group),
            (made) => made.includes(`join ${token}`),
          );
          removing.release();
          await removed;
          await app.register(`rhea-${number}`, token, installation);
        } finally {
          removing.release();
          await removed;
          await server.query("drop function later cascade");
        }
        await settled();
        expect(changesOf(stub.calls, group)).toEqual([`join ${token}`, `leave ${token}`]);
      },
    );

    describe("a broadcast", () => {
      const rows = async () => ({
        items: await server.query("select id, inbox from alerts_items where user_id = ''"),
        deliveries: await server.query(
          "select state, item_id, device_id, target, message, provider_id from alerts_deliveries where user_id = '' and kind = 'push'",
        ),
      });
      const post = (options: object, fail = false) =>
        app.act("/announce", { name: "post", input: {}, to: { group: "depot" }, ...options }, fail);
      const ended = () =>
        eventually(rows, ({ deliveries }) =>
          deliveries.every(({ state }) => state !== "pending" && state !== "sending"),
        );

      test("is one row and one call, whatever the audience, and one under one key", async () => {
        stub.answerWith(() => ({ status: "accepted", id: "broadcast-1" }));
        const receipt = await post({ idempotencyKey: "post/1" });
        expect(receipt).toMatchObject({
          duplicate: false,
          channels: { inbox: "off", push: "queued" },
        });
        const { items, deliveries } = await ended();
        expect(items).toHaveLength(1);
        expect(Boolean(items[0]!["inbox"])).toBe(false);
        expect(deliveries).toEqual([
          {
            state: "sent",
            item_id: receipt["id"],
            device_id: null,
            target: null,
            message: null,
            provider_id: "broadcast-1",
          },
        ]);
        expect(stub.calls).toMatchObject([
          { entry: "default", target: { kind: "audience", audience: { group: "depot" } } },
        ]);

        expect(await post({ idempotencyKey: "post/1" })).toEqual({ ...receipt, duplicate: true });
        expect((await rows()).deliveries).toHaveLength(1);
      });

      test("of the provider's own audience has every language", async () => {
        stub.answerWith(accept);
        const to = { provider: { included_segments: ["Active"] } };
        await app.act("/announce", { name: "campaign", input: {}, to });
        await ended();
        expect(stub.calls).toMatchObject([
          {
            entry: "users",
            target: { kind: "audience", audience: to },
            message: { title: "A new post", localized: { ar: { title: "مقال جديد", body: "x" } } },
          },
        ]);
      });

      test("that is refused or rolled back stores nothing", async () => {
        const before = await rows();
        // The adapter takes 1,500 bytes for an audience, where 3,000 fit a device.
        expect(await post({ input: { size: 1_600 } })).toEqual({
          refused: "RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE",
        });
        expect(await post({ to: "ada" })).toEqual({ refused: "RELKIT_NOTIFICATION_RECIPIENTS" });
        expect(await post({ to: { group: "depot/cairo" } })).toEqual({
          refused: "RELKIT_NOTIFICATION_GROUP",
        });
        await post({}, true);
        expect(await rows()).toEqual(before);
      });

      test("that matched nobody is skipped, and is no choice of a user", async () => {
        stub.answerWith(() => ({ status: "gone", reason: "No device is in the group." }));
        await post({});
        const { deliveries } = await ended();
        expect(deliveries.filter(({ state }) => state === "skipped")).toHaveLength(1);
        const { body } = await server.request("ada", "GET", "/preferences");
        expect(JSON.stringify(body)).toContain("orders.herald");
        expect(JSON.stringify(body)).not.toContain("orders.post");
      });
    });

    removalCases(() => ({ stub, server, app, settled }));
  });
}
