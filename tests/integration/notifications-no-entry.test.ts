/**
 * Groups in an application without a push entry (Labs, design D23): the membership is stored for a
 * provider that comes later, and no call waits for one that is not there.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { importedRepositoriesOf } from "../../packages/relkit/dist/database/imported-entities.js";
import { defineFunction } from "../../packages/relkit/dist/functions/index.js";
import { s } from "../../packages/relkit/dist/schema/index.js";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { notificationsApp, type NotificationsApp } from "./notifications-service-fixture.ts";

let app: NotificationsApp;
beforeAll(async () => {
  app = await notificationsApp();
}, 300_000);
afterAll(() => app?.close());
registerCommandCleanup();

interface Table {
  findMany(options: object): Promise<readonly Record<string, unknown>[]>;
}

/** Reads the members of every group and the kinds of the queued calls. */
const readTables = defineFunction({
  id: "test.readTables",
  input: s.object({}),
  output: s.object({ members: s.array(s.unknown()), calls: s.array(s.unknown()) }),
  dependencies: { databases: ["database"] } as {},
  handler: async (_input, context) => {
    const { alertsMemberships, alertsDeliveries } = importedRepositoriesOf(
      Reflect.get(context, "database"),
    ) as Readonly<Record<string, Table>>;
    return {
      members: (await alertsMemberships!.findMany({})).map(({ userId, group }) => [userId, group]),
      calls: (await alertsDeliveries!.findMany({})).map(({ kind }) => kind),
    };
  },
});

test("a user who is added to a group is stored, and no call is queued", async () => {
  await app.call("addToGroup", { group: "depot", users: ["ada"] });
  const read = readTables as unknown as Parameters<typeof app.app.runtime.invoke>[0];
  expect(await app.app.runtime.invoke(read, {} as never)).toEqual({
    members: [["ada", "depot"]],
    calls: [],
  } as never);
});
