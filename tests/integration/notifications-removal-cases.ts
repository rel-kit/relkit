/**
 * `cancel` and `removeUser` (Labs, design D26), as cases of `notifications-groups.test.ts`, whose
 * servers they share.
 */
import { describe, expect, test } from "bun:test";
import type { groupsClient } from "./notifications-groups-app.ts";
import { eventually, type PushStub } from "./notifications-push-stub.ts";
import type { NotificationsServer } from "./notifications-server-fixture.ts";

/** What the running suite gives. */
export interface Suite {
  readonly stub: PushStub;
  readonly server: NotificationsServer;
  readonly app: ReturnType<typeof groupsClient>;
  /** Waits until no call of a group, a user or a cancellation is left. */
  readonly settled: () => Promise<unknown>;
}

const TABLES = ["items", "deliveries", "devices", "preferences", "memberships"];

/**
 * Declares the cases.
 * @param suite - Reads what is running, once the tests run.
 */
export function removalCases(suite: () => Suite): void {
  const send = async (name: string, to: string) => {
    const { app } = suite();
    const input = { placed: "2026-12-24" };
    return (await app.act("/announce", { name, to, input }))["id"] as string;
  };
  const recall = (name: string, id: string, fail = false) =>
    suite().app.act("/recall", { name, id }, fail);
  const itemsOf = (user: string) =>
    suite().server.query(`select id from alerts_items where user_id = '${user}'`);
  const pushesOf = (user: string) =>
    suite().server.query(
      `select state, message, target, provider_id, lease_owner from alerts_deliveries where user_id = '${user}' and kind = 'push'`,
    );
  const pushIs = (user: string, state: string) =>
    eventually(
      () => pushesOf(user),
      (rows) => rows.length > 0 && rows.every((row) => row["state"] === state),
    );
  const none = { stopped: 0, recalling: 0, sent: 0 };

  describe("cancel", () => {
    test("before the push left: the row goes, the push never leaves, and a second one finds nothing", async () => {
      const { app, stub } = suite();
      stub.answerWith(() => ({ status: "accepted" }));
      await app.register("ida", "ida-1");
      // Its push waits two minutes.
      const id = await send("placed", "ida");
      expect(await recall("placed", id, true)).toBeUndefined();
      expect(await itemsOf("ida")).toHaveLength(1);
      expect(await recall("arrived", id)).toEqual({ id, inbox: "none", push: none });

      expect(await recall("placed", id)).toEqual({
        id,
        inbox: "removed",
        push: { ...none, stopped: 1 },
      });
      expect(await itemsOf("ida")).toEqual([]);
      expect(await pushesOf("ida")).toMatchObject([
        { state: "cancelled", message: null, target: null },
      ]);
      expect(stub.calls.filter(({ message }) => message !== undefined)).toEqual([]);
      expect(await recall("placed", id)).toEqual({ id, inbox: "none", push: none });
    });

    test("an ID that no send gave changes nothing", async () => {
      for (const id of [crypto.randomUUID(), "message-1", ""])
        expect(await recall("placed", id)).toEqual({ id, inbox: "none", push: none });
    });

    test("after it left: an adapter that can is asked by the provider's ID, and no other one", async () => {
      const { app, stub, settled } = suite();
      stub.answerWith(({ message }) => ({
        status: "accepted",
        ...(message === undefined ? {} : { id: `provider-${message.notification}` }),
      }));
      await app.register("jon", "jon-1");
      const arrived = await send("arrived", "jon");
      await pushIs("jon", "sent");
      expect(await recall("arrived", arrived)).toMatchObject({ push: { ...none, sent: 1 } });

      const herald = await send("herald", "kim");
      await pushIs("kim", "sent");
      expect(await recall("herald", herald)).toMatchObject({
        inbox: "removed",
        push: { ...none, recalling: 1 },
      });
      await settled();
      expect(stub.calls.flatMap(({ cancelled }) => cancelled ?? [])).toEqual([
        "provider-orders.herald",
      ]);
    });

    test("while it leaves: the call ends, is not made again, and the message is recalled", async () => {
      const { stub, settled } = suite();
      const held = Promise.withResolvers<void>();
      stub.answerWith(async ({ message }) => {
        if (message === undefined) return { status: "accepted" };
        await held.promise;
        return { status: "accepted", id: "provider-late" };
      });
      const id = await send("herald", "lea");
      await eventually(
        () => stub.calls,
        (calls) => calls.length === 1,
      );
      expect(await recall("herald", id)).toMatchObject({ push: { ...none, recalling: 1 } });
      held.resolve();
      await settled();
      expect(stub.calls.map(({ cancelled }) => cancelled)).toEqual([undefined, "provider-late"]);
      expect(await pushesOf("lea")).toMatchObject([
        { state: "cancelled", provider_id: "provider-late", lease_owner: null },
      ]);
    });

    test("of a broadcast stops or recalls its one push", async () => {
      const { app, stub, settled } = suite();
      stub.answerWith(() => ({ status: "accepted", id: "provider-campaign" }));
      const to = { provider: { included_segments: ["Recalled"] } };
      const { id } = await app.act("/announce", { name: "campaign", input: {}, to });
      await eventually(
        () => suite().server.query(`select state from alerts_deliveries where item_id = '${id}'`),
        ([row]) => row?.["state"] === "sent",
      );
      expect(await recall("campaign", id)).toMatchObject({
        inbox: "none",
        push: { ...none, recalling: 1 },
      });
      await settled();
      expect(stub.calls.at(-1)).toMatchObject({ cancelled: "provider-campaign" });
    });
  });

  describe("removeUser", () => {
    /** Every place of the service's tables that holds a word, by table. */
    const holding = async (word: string) => {
      const found = [];
      for (const table of TABLES) {
        const rows = await suite().server.query(`select * from alerts_${table}`);
        if (JSON.stringify(rows).includes(word)) found.push(table);
      }
      return found;
    };
    const settle = async (user: string) => {
      const { app, server, settled } = suite();
      await app.register(user, `${user}-token-1`);
      await app.register(user, `${user}-token-2`);
      await app.add("leaving", user);
      await send("arrived", user);
      await pushIsGone(user);
      // This one still waits.
      await send("placed", user);
      await server.request(user, "POST", "/preference", {
        notification: "orders.arrived",
        channel: "push",
        enabled: false,
      });
      await settled();
    };
    const pushIsGone = (user: string) =>
      eventually(
        () => pushesOf(user),
        (rows) => rows.filter(({ state }) => state === "sent").length === 2,
      );

    test("leaves nothing of the user, tells each provider, and changes no one else's rows", async () => {
      const { app, stub, settled } = suite();
      stub.answerWith(() => ({ status: "accepted" }));
      await settle("mia");
      await settle("mia-the-other");
      const others = async () => {
        const rows = [];
        for (const table of TABLES)
          rows.push(
            await suite().server.query(
              `select * from alerts_${table} where user_id = 'mia-the-other' order by id`,
            ),
          );
        return rows;
      };
      const before = await others();
      expect(await holding('"mia"')).toEqual(TABLES);

      await app.act("/accounts", { userId: "mia" }, true);
      expect(await holding('"mia"')).toEqual(TABLES);
      stub.answerWith(() => ({ status: "accepted" }));
      expect(await app.act("/accounts", { userId: "mia" })).toEqual({});
      for (const user of ["items", "devices", "preferences", "memberships"])
        expect(await holding('"mia"')).not.toContain(user);
      await settled();
      expect(await holding('"mia"')).toEqual([]);
      expect(await holding("mia-token")).toEqual([]);
      expect(stub.calls.map(({ entry, change }) => [entry, change?.kind]).sort()).toEqual([
        ["default", "leave"],
        ["default", "leave"],
        ["users", "forget"],
      ]);
      expect(await others()).toEqual(before);
      // An account that was never here, and one without an ID.
      expect(await app.act("/accounts", { userId: "nobody-here" })).toEqual({});
      expect(await app.act("/accounts", { userId: "" })).toHaveProperty("refused");
      await settled();
    });

    test("while calls of the user run: none of them brings anything back", async () => {
      const { app, stub, settled } = suite();
      const held = Promise.withResolvers<void>();
      await app.register("noa", "noa-token");
      await settled();
      stub.answerWith(async ({ change }) => {
        if (change?.kind === "join" || change === undefined) await held.promise;
        return { status: "accepted" };
      });
      await app.add("staying", "noa");
      await send("arrived", "noa");
      await eventually(
        () => stub.calls.length,
        (count) => count === 3,
      );
      await app.act("/accounts", { userId: "noa" });
      held.resolve();
      await settled();
      expect(await holding("noa")).toEqual([]);
      const changes = stub.calls.map(({ entry, change }) => [entry, change?.kind]);
      expect(changes.filter(([entry]) => entry === "default").at(-1)).toEqual(["default", "leave"]);
      expect(changes.filter(([entry]) => entry === "users").at(-1)).toEqual(["users", "forget"]);
    });

    test("a message that is being taken back is still taken back", async () => {
      const { app, stub, settled } = suite();
      stub.answerWith(() => ({ status: "accepted", id: "provider-parcel" }));
      const id = await send("herald", "pia");
      await pushIs("pia", "sent");
      stub.answerWith(() => ({ status: "retry", reason: "503", retryAfterMs: 60_000 }));
      await recall("herald", id);
      await eventually(
        () => stub.calls.length,
        (count) => count === 1,
      );
      await eventually(
        () => suite().server.query("select state from alerts_deliveries where kind = 'cancel'"),
        (rows) => rows.some(({ state }) => state === "pending"),
      );
      await app.act("/accounts", { userId: "pia" });
      stub.answerWith(() => ({ status: "accepted" }));
      await settled();
      expect(stub.calls.map(({ cancelled }) => cancelled)).toContain("provider-parcel");
      expect(await holding('"pia"')).toEqual([]);
    });

    test("a call the provider refuses keeps the user, so that the owner can see who is left", async () => {
      const { app, stub, settled } = suite();
      stub.answerWith(() => ({ status: "refused", scope: "message", reason: "No." }));
      await app.act("/accounts", { userId: "olaf" });
      await settled();
      expect(
        await suite().server.query(
          "select kind, state, target from alerts_deliveries where user_id = 'olaf'",
        ),
      ).toEqual([{ kind: "forget", state: "failed", target: null }]);
    });
  });
}
