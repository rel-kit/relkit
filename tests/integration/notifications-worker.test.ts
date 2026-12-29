/**
 * The worker of a built server (Labs, design D8), on SQLite and, with `RELKIT_TEST_POSTGRES_URL` and
 * `RELKIT_TEST_MYSQL_URL`, on Postgres and MySQL: a send leaves at once through its entry, and what
 * the provider answers is kept without what is private. `notifications-push.test.ts` shows that a
 * server under the role `api` delivers nothing.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { DIALECTS, MYSQL } from "./imported-service-dialects.ts";
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { PUSH_FILES } from "./notifications-push-app.ts";
import { eventually, startPushStub, type PushStub } from "./notifications-push-stub.ts";
import { notificationsServer, type NotificationsServer } from "./notifications-server-fixture.ts";

const APP_URL = "https://shop.example";

const FILES = {
  ...PUSH_FILES,
  "relkit.config.ts": PUSH_CONFIG.replace("beacon()", `beacon({ appUrl: "${APP_URL}" })`),
};

for (const dialect of [...DIALECTS, ...MYSQL]) {
  describe(dialect.name, () => {
    let stub: PushStub;
    let server: NotificationsServer;
    beforeAll(async () => {
      stub = startPushStub();
      server = await notificationsServer(dialect, { files: FILES, env: stub.env });
    }, 300_000);
    afterAll(async () => {
      await server?.stop();
      stub?.stop();
    });

    const place = async (name: string, user: string) => {
      const answer = await server.request("ada", "POST", "/place", { name, to: [user] });
      expect(answer.status, server.output().slice(-2_000)).toBe(200);
    };
    const register = async (user: string, token: string) => {
      const answer = await server.request(user, "POST", "/devices", {
        installationId: crypto.randomUUID(),
        adapter: "beacon",
        platform: "web",
        address: { kind: "token", token },
      });
      expect(answer.status, server.output().slice(-2_000)).toBe(200);
    };
    const ended = (user: string) =>
      eventually(
        () =>
          server.query(
            `select state, attempts, last_error, provider_id, message from alerts_deliveries where user_id = '${user}'`,
          ),
        (rows) => rows.length > 0 && rows.every(({ attempts }) => Number(attempts) > 0),
      ).then(() =>
        eventually(
          () => server.query(`select * from alerts_deliveries where user_id = '${user}'`),
          (rows) => rows.every(({ state }) => state !== "sending"),
        ),
      );

    test("a send reaches the device through its entry, with an absolute address", async () => {
      stub.answerWith(() => ({ status: "accepted", id: "message-1" }));
      await register("ben", "token-of-ben");
      await place("arrived", "ben");
      const rows = await ended("ben");
      expect(rows).toMatchObject([
        { state: "sent", provider_id: "message-1", attempts: 1, message: null },
      ]);
      // The whole call: an adapter gets nothing else of the application.
      expect<unknown>(stub.calls).toEqual([
        {
          entry: "default",
          idempotencyKey: String(rows[0]!["id"]),
          process: expect.any(Number),
          target: {
            kind: "device",
            platform: "web",
            address: { kind: "token", token: "token-of-ben" },
          },
          message: {
            id: String(rows[0]!["id"]),
            title: "Order placed",
            body: "push 2026",
            url: `${APP_URL}/orders/1`,
            data: {},
            notification: "orders.arrived",
            urgency: "active",
            ttlSeconds: expect.any(Number),
          },
        },
      ]);
    }, 30_000);

    test("a send wakes the worker once it has committed", async () => {
      const waits: number[] = [];
      for (let send = 0; send < 7; send += 1) {
        stub.answerWith(() => ({ status: "accepted" }));
        await place("herald", `woken-${send}`);
        const answered = Date.now();
        await eventually(
          () => stub.calls.length,
          (calls) => calls === 1,
        );
        waits.push(Date.now() - answered);
      }
      // The next look is a second after the last, so the poll alone would take about that long.
      expect(waits.sort((left, right) => left - right)[3], waits.join()).toBeLessThan(500);
    }, 30_000);

    test("a dead address removes that device and keeps the user's others", async () => {
      await register("cleo", "token-dead");
      await register("cleo", "token-alive");
      stub.answerWith(({ target }) =>
        JSON.stringify(target).includes("token-dead")
          ? { status: "gone", reason: "UNREGISTERED" }
          : { status: "accepted" },
      );
      await place("arrived", "cleo");
      expect((await ended("cleo")).map(({ state }) => state).sort()).toEqual(["sent", "skipped"]);
      expect(
        await server.query("select address from alerts_devices where user_id = 'cleo'"),
      ).toEqual([{ address: "token-alive" }]);
    }, 30_000);

    test("a field the provider refuses ends that push alone, and keeps its device", async () => {
      await register("finn", "token-refused");
      await register("finn", "token-taken");
      stub.answerWith(({ target }) =>
        JSON.stringify(target).includes("token-refused")
          ? { status: "refused", scope: "message", reason: "Unknown field android.colour" }
          : { status: "accepted" },
      );
      await place("arrived", "finn");
      const rows = await ended("finn");
      expect(rows.map(({ state, last_error }) => [state, last_error]).sort()).toEqual([
        ["failed", "Unknown field android.colour"],
        ["sent", null],
      ]);
      expect(
        await server.query("select id from alerts_devices where user_id = 'finn'"),
      ).toHaveLength(2);
    }, 30_000);

    test("nothing of a request that an adapter throws is kept or printed", async () => {
      await register("dora", "token-private-of-dora");
      stub.answerWith(() => ({ throws: true }));
      await place("arrived", "dora");
      const rows = await ended("dora");
      expect(rows).toMatchObject([{ state: "pending", attempts: 1 }]);
      expect(String(rows[0]!["last_error"])).toBe("The adapter threw an error.");
      expect(server.output()).not.toContain("token-private-of-dora");
    }, 30_000);

    test("a refused key keeps the rows and the devices, and one line names the entry", async () => {
      await register("emil", "token-private-of-emil");
      stub.answerWith(({ target }) => ({
        status: "refused",
        scope: "connection",
        reason: `401 for ${JSON.stringify(target)}`,
      }));
      await place("arrived", "emil");
      await eventually(
        () => stub.calls.length,
        (calls) => calls > 0,
      );
      const [row] = await eventually(
        () => server.query("select * from alerts_deliveries where user_id = 'emil'"),
        ([found]) => found?.["last_error"] !== null,
      );
      expect(row).toMatchObject({ state: "pending", attempts: 0 });
      expect(String(row!["last_error"])).not.toContain("token-private");
      expect(
        await server.query("select id from alerts_devices where user_id = 'emil'"),
      ).toHaveLength(1);
      const lines = await eventually(
        () =>
          server
            .output()
            .match(/The provider of providers\.push\.default refused its credentials/gu),
        (found) => found !== null,
      );
      expect(lines).toHaveLength(1);
      expect(server.output()).toContain("RELKIT_NOTIFICATION_CONNECTION_REFUSED");
      expect(server.output()).not.toContain("token-private");
    }, 30_000);
  });
}
