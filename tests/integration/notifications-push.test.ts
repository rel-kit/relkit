/**
 * The pushes a send stores in a built server (Labs, design D3 and D6), on SQLite and, with
 * `RELKIT_TEST_POSTGRES_URL` and `RELKIT_TEST_MYSQL_URL`, on Postgres and MySQL: one for each device
 * in its language, or one for a user whose devices the provider holds, with the row or not at all.
 * The server runs as `api`, so it delivers none of them: no provider is called, and the rows stay as
 * the send wrote them.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { DIALECTS, MYSQL } from "./imported-service-dialects.ts";
import { PUSH_FILES } from "./notifications-push-app.ts";
import { notificationsServer, type NotificationsServer } from "./notifications-server-fixture.ts";

interface Message {
  readonly title: string;
  readonly body?: string;
}
interface Delivery {
  readonly user_id: string;
  readonly device_id: string | null;
  readonly item_id: string;
  readonly message: Message;
  readonly [column: string]: unknown;
}
interface Receipt {
  readonly id: string;
  readonly duplicate: boolean;
  readonly channels: { readonly inbox: string; readonly push: string };
}

for (const dialect of [...DIALECTS, ...MYSQL]) {
  describe(dialect.name, () => {
    let server: NotificationsServer;
    beforeAll(async () => {
      server = await notificationsServer(dialect, {
        files: PUSH_FILES,
        env: { RELKIT_WORKER_ROLE: "api" },
      });
    }, 300_000);
    afterAll(async () => {
      try {
        expect(server?.output() ?? "").not.toContain("PUSH_PROVIDER_CALLED");
      } finally {
        await server?.stop();
      }
    });

    const place = (body: object) =>
      server.request<readonly Receipt[]>("ada", "POST", "/place", body);
    const register = async (user: string, locale?: string) => {
      const answer = await server.request(user, "POST", "/devices", {
        installationId: crypto.randomUUID(),
        adapter: "beacon",
        platform: "web",
        address: { kind: "token", token: crypto.randomUUID() },
        ...(locale === undefined ? {} : { locale }),
      });
      expect(answer.status, server.output().slice(-2_000)).toBe(200);
    };
    const deliveries = async (user: string) =>
      (
        (await server.query(
          `select * from alerts_deliveries where user_id = '${user}' and kind = 'push' order by id`,
        )) as readonly Delivery[]
      ).map((row) => ({
        ...row,
        message: (typeof row.message === "string"
          ? JSON.parse(row.message)
          : row.message) as Message,
      }));
    const items = (user: string) =>
      server.query(`select id, title, body from alerts_items where user_id = '${user}'`);
    const milliseconds = (value: unknown) => new Date(value as string | number | Date).getTime();

    test("each device gets a push in its own language", async () => {
      await register("two", "en-GB");
      await register("two", "ar-EG");
      // A language the application does not write.
      await register("two", "fr");
      const { status, body } = await place({ to: ["two"] });
      expect(status, server.output().slice(-2_000)).toBe(200);
      expect(body).toMatchObject([{ channels: { inbox: "stored", push: "queued" } }]);

      const stored = await deliveries("two");
      expect(stored.map(({ message }) => message.title).sort()).toEqual([
        "Order placed",
        "Order placed",
        "تم الطلب",
      ]);
      expect(new Set(stored.map((row) => row.device_id)).size).toBe(3);
      expect(stored.find(({ message }) => message.title === "تم الطلب")).toMatchObject({
        kind: "push",
        item_id: body[0]!.id,
        connection: "default",
        target: null,
        state: "pending",
        attempts: 0,
        message: {
          title: "تم الطلب",
          body: "push 2026",
          url: "/orders/1",
          data: {},
          notification: "orders.placed",
          urgency: "active",
          collapseKey: "order-2026",
          provider: { sound: "default" },
        },
      });
      const [row] = stored;
      const created = milliseconds(row!["created_at"]);
      expect(milliseconds(row!["next_at"]) - created).toBe(120_000);
      expect(milliseconds(row!["expires_at"]) - created).toBe(120_000 + 3_600_000);
    });

    test("the inbox has the language of the device seen last, and a send may name one", async () => {
      await register("reader", "ar");
      await place({ name: "quiet", to: ["reader", "visitor"] });
      expect(await items("reader")).toMatchObject([{ title: "تم الطلب", body: "inbox 2026" }]);
      expect(await items("visitor")).toMatchObject([{ title: "Order placed" }]);
      expect(await deliveries("reader")).toEqual([]);

      await register("named", "en");
      await place({ to: ["named"], locale: "ar" });
      expect(await items("named")).toMatchObject([{ title: "تم الطلب" }]);
      expect(await deliveries("named")).toMatchObject([{ message: { title: "تم الطلب" } }]);
    });

    test("a user without a device has a row and no push", async () => {
      const { body } = await place({ to: ["alone"] });
      expect(body).toMatchObject([{ channels: { inbox: "stored", push: "noDevice" } }]);
      expect(await items("alone")).toHaveLength(1);
      expect(await deliveries("alone")).toEqual([]);
    });

    test("a provider that holds the devices gets one push for a user", async () => {
      await register("held", "ar");
      await register("held", "ar");
      const { body } = await place({ name: "herald", to: ["held", "deviceless"] });
      expect(body.map(({ channels }) => channels.push)).toEqual(["queued", "queued"]);
      // The devices of the other entry are not read, not for the language either.
      expect(await deliveries("held")).toMatchObject([
        { device_id: null, target: null, connection: "users", message: { title: "Order placed" } },
      ]);
      expect(await deliveries("deviceless")).toHaveLength(1);
    });

    test("a push that is too large in any language stores nothing", async () => {
      await register("large", "ar");
      for (const [name, large, user] of [
        ["placed", "push", "large"],
        ["placed", "push", "large-alone"],
        ["placed", "ar", "large"],
        ["herald", "push", "large"],
      ]) {
        const { body } = await place({ name, to: ["large-first", user], large });
        expect(body as unknown, `${name} ${large} ${user}`).toEqual([
          { refused: "RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE" },
        ]);
        expect(await items(user!)).toEqual([]);
        expect(await deliveries(user!)).toEqual([]);
      }
      expect(await items("large-first")).toEqual([]);
    });

    test("a provider field that RelKit sets stores nothing", async () => {
      await register("owned");
      const { body } = await place({ to: ["owned"], large: "owned" });
      expect(body as unknown).toEqual([{ refused: "RELKIT_NOTIFICATION_PROVIDER_OPTION" }]);
      expect(await items("owned")).toEqual([]);
    });

    test("a repeated key queues nothing again, and a rollback takes the push back", async () => {
      await register("again");
      const send = { to: ["again"], idempotencyKey: "placed/1" };
      expect((await place({ ...send, fail: true })).status).toBe(500);
      expect(await deliveries("again")).toEqual([]);
      const [first] = (await place(send)).body;
      const [second] = (await place(send)).body;
      expect(first).toMatchObject({ duplicate: false, channels: { push: "queued" } });
      expect(second).toEqual({ ...first!, duplicate: true });
      expect(await deliveries("again")).toHaveLength(1);
    });

    test("500 users with devices are read and stored whole", async () => {
      const users = Array.from({ length: 500 }, (_, index) => `crowd-${index}`);
      const date = dialect.name === "sqlite" ? "0" : "'2026-01-01 00:00:00'";
      const uuid = (index: number, device: number) =>
        `00000000-0000-4000-8${String(device).padStart(3, "0")}-${String(index).padStart(12, "0")}`;
      const rows = users.flatMap((user, index) =>
        [1, 2, 3].map((device) => {
          const id = uuid(index, device);
          return `('${id}', '${id}', '${user}', 'beacon', 'web', 'token', '${id}', '${id}', 'ar', ${date}, ${date})`;
        }),
      );
      await server.query(
        `insert into alerts_devices (id, installation_id, user_id, adapter, platform, address_kind, address, address_hash, locale, created_at, last_seen_at) values ${rows.join(",")}`,
      );
      // More choices than a read returns when it names no limit; the last users made them.
      const off = users.slice(-150);
      await server.query(
        `insert into alerts_preferences (id, user_id, notification, channel, enabled) values ${off
          .map((user, index) => `('${uuid(index, 9)}', '${user}', 'orders.placed', 'push', false)`)
          .join(",")}`,
      );
      const { status, body } = await place({ to: users });
      expect(status, server.output().slice(-2_000)).toBe(200);
      expect(body.filter(({ channels }) => channels.push === "queued")).toHaveLength(350);
      expect(body.filter(({ channels }) => channels.push === "off")).toHaveLength(150);
      const [counted] = await server.query(
        "select count(*) as n from alerts_deliveries where user_id like 'crowd-%'",
      );
      expect(Number(counted!["n"])).toBe(1_050);
    }, 60_000);
  });
}
