/** What a change of a group asks of the database: a bounded number of statements for 500 users. */
import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import type { ServiceTables } from "../../src/notifications/service/context.js";
import { callsOfUsers, storeCalls } from "../../src/notifications/service/group-calls.js";
import { addMembers, groupsOf } from "../../src/notifications/service/memberships.js";
import { devicesByUser } from "../../src/notifications/service/user-devices.js";
import { addDevice, BEACON, HERALD, NOW, openTables } from "./worker-fixture.js";

/** The tables, counting each call of a repository. */
function counted(tables: ServiceTables) {
  const statements: string[] = [];
  const countedTable = (name: string, table: object) =>
    Object.fromEntries(
      Object.entries(table).map(([word, value]) => [
        word,
        typeof value !== "function"
          ? value
          : (...args: unknown[]) => {
              statements.push(`${name}.${word}`);
              return Reflect.apply(value, table, args);
            },
      ]),
    );
  const wrap = (given: ServiceTables) =>
    ({
      ...given,
      memberships: countedTable("memberships", given.memberships),
      deliveries: countedTable("deliveries", given.deliveries),
      devices: countedTable("devices", given.devices),
      transaction: (run: (inner: ServiceTables) => Promise<unknown>) =>
        given.transaction((inner) => run(wrap(inner as ServiceTables))),
    }) as ServiceTables;
  return { database: wrap(tables), statements };
}

const USERS = Array.from({ length: 500 }, (_, index) => `user-${String(index).padStart(3, "0")}`);
const now = new Date(NOW);

it.effect("500 users are added with two statements, and their calls with a few more", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    yield* addDevice(tables, { userId: USERS[499] });
    const { database, statements } = counted(tables);
    yield* Effect.promise(() => addMembers(database, "depot", USERS, now));
    expect(statements).toEqual(["memberships.findMany", "memberships.insertMany"]);
    expect(yield* Effect.promise(() => tables.memberships.count())).toBe(500);

    yield* Effect.promise(async () => {
      const devices = await devicesByUser(database, USERS);
      const change = { kind: "leave", group: "depot", users: USERS, devices } as const;
      await storeCalls(database, callsOfUsers([BEACON, HERALD], change), now);
    });
    expect(statements.length).toBeLessThan(20);
    expect(yield* Effect.promise(() => tables.deliveries.count())).toBe(1_000);
  }),
);

it.effect("users who are in the group stay, and the others are added", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    yield* Effect.promise(async () => {
      await addMembers(tables, "depot", USERS.slice(0, 3), now);
      await addMembers(tables, "depot", USERS.slice(0, 5), new Date(NOW + 60_000));
    });
    const rows = yield* Effect.promise(() =>
      tables.memberships.findMany({ orderBy: { userId: "asc" } }),
    );
    expect(rows.map(({ createdAt }) => createdAt.getTime() - NOW)).toEqual([
      0, 0, 0, 60_000, 60_000,
    ]);
  }),
);

it.effect("every group of a user is read, also past one page", () =>
  Effect.gen(function* () {
    const tables = yield* openTables;
    const groups = Array.from(
      { length: 1_200 },
      (_, index) => `g-${String(index).padStart(4, "0")}`,
    );
    yield* Effect.promise(async () => {
      for (let start = 0; start < groups.length; start += 400)
        await tables.memberships.insertMany({
          data: groups
            .slice(start, start + 400)
            .map((group) => ({ userId: "ada", group, createdAt: now })),
        });
      expect(await groupsOf(tables, "ada")).toEqual(groups);
    });
  }),
);
