/**
 * The invocation session of `relkit/database` on Postgres: a caught unique-key failure undoes only
 * its own savepoint, so a later write commits; a commit that fails returns
 * `RELKIT_DB_COMMIT_FAILED` and keeps nothing.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { defineDatabase, defineEntity, sql } from "relkit/database";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";
import { acquirePostgres, postgresAvailable } from "./postgres-harness.js";

const Ticket = defineEntity("Ticket", (t) => ({
  id: t.id(),
  code: t.string().unique(),
  note: t.string().default(""),
}));
const service = defineDatabase({ entities: { tickets: Ticket } });

describe.skipIf(!postgresAvailable)("invocation session on Postgres", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  test("a caught duplicate key is undone alone and a failed commit is coded", async () => {
    const database = (await acquirePostgres())!;
    cleanups.push(database.close);
    const active = await activateDatabaseService(service, {
      connection: { entry: "default", adapterId: "postgres", url: database.url },
      postgresDriver: () => import("../src/database/index.js"),
    });
    cleanups.push(active.close);
    await active.createSchema();
    const services = new Map([["main", active]]) as never;
    type Db = typeof active.context;
    await runDatabaseInvocation(services, {}, async (invocation) => {
      const db = invocation.database("main") as Db;
      await db.tickets.insert({ data: { code: "A" } });
      await expect(db.tickets.insert({ data: { code: "A" } })).rejects.toThrow();
      await db.tickets.insert({ data: { code: "B" } });
    });
    expect(
      (await active.context.tickets.findMany({ orderBy: { code: "asc" } })).map((row) => row.code),
    ).toEqual(["A", "B"]);
    // A deferred constraint is checked at commit, so the commit itself fails.
    await active.context.query(sql`update tickets set note = code`);
    await active.context.query(
      sql`alter table tickets add constraint note_once unique (note) deferrable initially deferred`,
    );
    const failed = runDatabaseInvocation(services, {}, async (invocation) => {
      const db = invocation.database("main") as Db;
      await db.tickets.insert({ data: { code: "C", note: "A" } });
      return "response body";
    });
    await expect(failed).rejects.toMatchObject({ code: "RELKIT_DB_COMMIT_FAILED" });
    expect(await active.context.tickets.count({ where: { code: "C" } })).toBe(0);
  });
});
