/**
 * `registerDevice` and `unregisterDevice` in a built server (Labs, design D10), on SQLite and, with
 * `RELKIT_TEST_POSTGRES_URL` and `RELKIT_TEST_MYSQL_URL`, on Postgres and MySQL: an installation and
 * an address belong to one user at a time, also when several requests claim them at once.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { DIALECTS, MYSQL } from "./imported-service-dialects.ts";
import { routes } from "./notifications-server-app.ts";
import { notificationsServer, type NotificationsServer } from "./notifications-server-fixture.ts";

const FILES = {
  "src/routes/devices/route.ts": routes('POST: "alerts.registerDevice"'),
  "src/routes/devices/[installationId]/route.ts": routes('DELETE: "alerts.unregisterDevice"'),
};

interface DeviceRow {
  readonly id: string;
  readonly user_id: string;
  readonly address: string;
  readonly locale: string | null;
}

for (const dialect of [...DIALECTS, ...MYSQL]) {
  describe(dialect.name, () => {
    let server: NotificationsServer;
    beforeAll(async () => {
      server = await notificationsServer(dialect, { files: FILES });
    }, 300_000);
    afterAll(() => server?.stop());

    const register = (
      user: string | null,
      installationId: string,
      token: string,
      given: object = {},
    ) =>
      server.request<{ error?: { name?: string } }>(user, "POST", "/devices", {
        installationId,
        adapter: "beacon",
        platform: "web",
        address: { kind: "token", token },
        ...given,
      });
    const unregister = (installationId: string) =>
      server.request(null, "DELETE", `/devices/${installationId}`);
    const devices = async (where: string) =>
      (await server.query(
        `select id, user_id, address, locale from alerts_devices where ${where}`,
      )) as unknown as readonly DeviceRow[];

    test("an installation that registers a new address keeps its row", async () => {
      const installation = crypto.randomUUID();
      const first = await register("one", installation, "one-first", { locale: "ar-EG" });
      expect(first, server.output().slice(-3_000)).toEqual({ status: 200, body: {} });
      const [before] = await devices("user_id = 'one'");
      expect(before).toMatchObject({ address: "one-first", locale: "ar-EG" });
      expect((await register("one", installation.toUpperCase(), "one-second")).status).toBe(200);
      expect(await devices("user_id = 'one'")).toEqual([
        { id: before!.id, user_id: "one", address: "one-second", locale: null },
      ]);
    });

    test("an installation moves to the user who registers it, under a new ID", async () => {
      const installation = crypto.randomUUID();
      await register("left", installation, "shared-browser");
      const [before] = await devices("user_id = 'left'");
      expect((await register("came", installation, "shared-browser")).status).toBe(200);
      expect(await devices("user_id = 'left'")).toEqual([]);
      const [after] = await devices("user_id = 'came'");
      expect(after!.address).toBe("shared-browser");
      // A push that waits for the first user finds no device.
      expect(after!.id).not.toBe(before!.id);
    });

    test("an address moves too, from another user and from another installation", async () => {
      await register("holder", crypto.randomUUID(), "moving");
      expect((await register("taker", crypto.randomUUID(), "moving")).status).toBe(200);
      expect((await register("taker", crypto.randomUUID(), "moving")).status).toBe(200);
      expect(await devices("address = 'moving'")).toMatchObject([{ user_id: "taker" }]);
    });

    test("two devices that exchange their addresses both keep one", async () => {
      const [first, second] = [crypto.randomUUID(), crypto.randomUUID()];
      await register("swap", first, "swap-a");
      await register("swap", second, "swap-b");
      expect((await register("swap", first, "swap-b")).status).toBe(200);
      expect((await register("swap", second, "swap-a")).status).toBe(200);
      const found = await devices("user_id = 'swap'");
      expect(found.map(({ address }) => address).sort()).toEqual(["swap-a", "swap-b"]);
    });

    test("requests that claim one installation, one address or both at once leave one row", async () => {
      const claims = async (name: string, of: (index: number) => readonly [string, string]) => {
        // MySQL can undo one of many requests in a deadlock; the crowd below covers that.
        const requests = dialect.name === "mysql" ? 2 : 8;
        const answers = await Promise.all(
          Array.from({ length: requests }, (_, index) =>
            register(`${name}-${index % 3}`, ...of(index)),
          ),
        );
        const statuses = answers.map(({ status }) => status);
        expect(statuses, `${name}\n${server.output().slice(-2_000)}`).toEqual(
          Array(requests).fill(200),
        );
        return devices(`user_id like '${name}-%'`);
      };
      for (let round = 0; round < 3; round += 1) {
        const installation = crypto.randomUUID();
        const both = await claims(`both${round}`, () => [installation, `both${round}`]);
        expect(both).toHaveLength(1);
        const one = crypto.randomUUID();
        expect(
          await claims(`inst${round}`, (index) => [one, `inst${round}-${index}`]),
        ).toHaveLength(1);
        const address = await claims(`addr${round}`, () => [crypto.randomUUID(), `addr${round}`]);
        expect(address).toHaveLength(1);
      }
    }, 120_000);

    test.if(dialect.name === "mysql")(
      "more requests than MySQL can order fail whole or store one row, and never two",
      async () => {
        const [installation, shared] = [crypto.randomUUID(), crypto.randomUUID()];
        const crowds: Record<string, (index: number) => readonly [string, string]> = {
          both: () => [installation, "crowded"],
          installation: (index) => [shared, `crowded-${index}`],
          address: () => [crypto.randomUUID(), "crowded-address"],
        };
        for (const [name, of] of Object.entries(crowds)) {
          const answers = await Promise.all(
            Array.from({ length: 24 }, (_, index) =>
              register(`crowd-${name}-${index % 3}`, ...of(index)),
            ),
          );
          const statuses = answers.map(({ status }) => status);
          expect(statuses.filter((status) => status !== 200 && status !== 500)).toEqual([]);
          expect(await devices(`user_id like 'crowd-${name}-%'`), name).toHaveLength(
            statuses.includes(200) ? 1 : 0,
          );
        }
      },
      60_000,
    );

    test("the twenty-first device takes the place of the one seen longest ago", async () => {
      const installations = Array.from({ length: 20 }, () => crypto.randomUUID());
      for (const [index, installation] of installations.entries()) {
        await register("many", installation, `many-${index}`);
        await server.query(
          `update alerts_devices set last_seen_at = ${dialect.name === "sqlite" ? 1_000 + index : `'2026-01-01 00:00:${String(index).padStart(2, "0")}'`} where address = 'many-${index}'`,
        );
      }
      // The oldest is seen again, so the next one goes.
      await register("many", installations[0]!, "many-0");
      expect(await devices("user_id = 'many'")).toHaveLength(20);
      expect((await register("many", crypto.randomUUID(), "many-20")).status).toBe(200);
      const kept = (await devices("user_id = 'many'")).map(({ address }) => address);
      expect(kept).toHaveLength(20);
      expect(kept).toContain("many-0");
      expect(kept).toContain("many-20");
      expect(kept).not.toContain("many-1");
    }, 60_000);

    test("a device is removed without a session, with one answer whether it exists", async () => {
      const installation = crypto.randomUUID();
      await register("leaver", installation, "leaver");
      const removed = await unregister(installation);
      expect(removed, JSON.stringify(removed.body)).toEqual({ status: 200, body: {} });
      expect(await devices("user_id = 'leaver'")).toEqual([]);
      expect(await unregister(installation)).toEqual(removed);
      expect((await unregister("leaver")).status).toBe(422);
    });

    test("only an adapter that sends to such a device is accepted", async () => {
      const refusedWith = async (given: object) => {
        const { status, body } = await register("refused", crypto.randomUUID(), "refused", given);
        return { status, body: JSON.stringify(body) };
      };
      for (const given of [
        { adapter: "fcm" },
        // It holds the devices itself.
        { adapter: "herald" },
        { address: { kind: "fid", fid: "refused" } },
      ])
        expect(await refusedWith(given)).toEqual({
          status: 409,
          body: expect.stringContaining("deviceNotAccepted"),
        });
      expect((await refusedWith({ locale: "../../en" })).status).toBe(422);
      expect(await devices("user_id = 'refused'")).toEqual([]);
    });

    test("a device needs a signed-in user", async () => {
      expect((await register(null, crypto.randomUUID(), "nobody")).status).toBe(401);
      expect(await devices("address = 'nobody'")).toEqual([]);
    });
  });
}
