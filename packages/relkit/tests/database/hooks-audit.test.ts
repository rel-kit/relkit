/**
 * Entity hooks and the audit trail (Labs) on in-memory SQLite: hooks run around the key writes and
 * each run is a `relkit.database.hook` span with the entity and hook name; a throwing hook fails the
 * write with `RELKIT_DB_HOOK_FAILED`, names the hook on the write's span, and leaves no row; an
 * audited update writes one record naming the actor, the entity and the fields, without a value;
 * bulk methods write no record; a write inside `database.transaction` names the actor too.
 */
import { NodeSqliteDialect } from "@mikro-orm/sql";
import { expect, test } from "vitest";
import { defineDatabase, defineEntity } from "../../src/database/index.js";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import { runDatabaseInvocation } from "../../src/database/database-invocation.js";
import { traced } from "./telemetry-harness.js";

const calls: string[] = [];
const Account = defineEntity(
  "Account",
  (t) => ({ id: t.id(), email: t.string().unique(), plan: t.string(), seats: t.integer() }),
  {
    audit: true,
    hooks: {
      beforeInsert: ({ data }) => {
        calls.push("beforeInsert");
        if (data.email === "blocked@acme.com") throw new Error("blocked domain");
      },
      afterInsert: () => void calls.push("afterInsert"),
      afterUpdate: () => void calls.push("afterUpdate"),
      afterDelete: () => void calls.push("afterDelete"),
    },
  },
);
const database = defineDatabase({ entities: { accounts: Account } });

/** Opens the service on in-memory SQLite with telemetry, so spans are recorded. */
async function open() {
  const active = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => new NodeSqliteDialect(path),
    telemetry: {},
  });
  await active.createSchema();
  return active;
}

/** Reads the audit trail with SQL. */
async function audits(active: Awaited<ReturnType<typeof open>>) {
  return (await active.orm.em
    .getConnection()
    .execute("select * from relkit_audit_records order by at")) as Record<string, unknown>[];
}

test("hooks run around key writes and are counted per entity and hook", async () => {
  const active = await open();
  try {
    calls.length = 0;
    const { spans } = await traced(async () => {
      const row = await active.context.accounts.insert({
        data: { email: "a@acme.com", plan: "free", seats: 1 },
      });
      await active.context.accounts.update({ where: { id: row.id }, data: { plan: "pro" } });
      await active.context.accounts.delete({ where: { id: row.id } });
    });
    expect(calls).toEqual(["beforeInsert", "afterInsert", "afterUpdate", "afterDelete"]);
    const hooks = spans.filter((span) => span.name === "relkit.database.hook");
    expect(hooks.map((span) => span.attributes?.["relkit.database.hook"])).toEqual([
      "beforeInsert",
      "afterInsert",
      "afterUpdate",
      "afterDelete",
    ]);
    expect(hooks.every((span) => span.attributes?.["relkit.database.entity"] === "Account")).toBe(
      true,
    );
  } finally {
    await active.close();
  }
});

test("a throwing hook fails the write, names itself on the write's span and keeps no row", async () => {
  const active = await open();
  try {
    let failure: unknown;
    const { spans } = await traced(async () => {
      failure = await active.context.accounts
        .insert({ data: { email: "blocked@acme.com", plan: "free", seats: 1 } })
        .catch((error: unknown) => error);
    });
    expect(String((failure as Error).message)).toContain("RELKIT_DB_HOOK_FAILED");
    const insert = spans.find((span) => span.name === "relkit.database.insert");
    expect(insert?.attributes).toMatchObject({
      "relkit.database.hook": "Account.beforeInsert",
      "error.message": "database.insert failed: RELKIT_DB_HOOK_FAILED",
    });
    expect(await active.context.accounts.count()).toBe(0);
    expect(await audits(active)).toEqual([]);
  } finally {
    await active.close();
  }
});

test("an audited update records the actor, the entity and the fields, never a value", async () => {
  const active = await open();
  try {
    const services = new Map([["main", active]]);
    await runDatabaseInvocation(
      services as never,
      { routing: { access: "write", actor: async () => "user_42" } },
      async (invocation) => {
        const db = invocation.database("main") as typeof active.context;
        const row = await db.accounts.insert({
          data: { email: "b@acme.com", plan: "free", seats: 1 },
        });
        await db.accounts.update({ where: { id: row.id }, data: { plan: "pro", seats: 5 } });
        await db.accounts.updateMany({ where: {}, data: { seats: 9 } });
      },
    );
    const records = await audits(active);
    expect(records.map((record) => record.action)).toEqual(["insert", "update"]);
    const update = records[1]!;
    expect(update).toMatchObject({ actor: "user_42", entity: "Account", action: "update" });
    expect(JSON.parse(String(update.fields))).toEqual(["plan", "seats"]);
    const text = JSON.stringify(records);
    for (const value of ["b@acme.com", "pro", '"free"']) expect(text).not.toContain(value);
  } finally {
    await active.close();
  }
});

test("a write inside database.transaction, nested or not, records the actor", async () => {
  const active = await open();
  try {
    const services = new Map([["main", active]]);
    await runDatabaseInvocation(
      services as never,
      { routing: { access: "write", actor: async () => "user_42" } },
      async (invocation) => {
        const db = invocation.database("main") as typeof active.context;
        await db.transaction(async (tx) => {
          const inner = tx as typeof active.context;
          await inner.accounts.insert({ data: { email: "c@acme.com", plan: "free", seats: 1 } });
          await inner.transaction(async (nested) => {
            const deeper = nested as typeof active.context;
            await deeper.accounts.update({ where: { email: "c@acme.com" }, data: { seats: 2 } });
          });
        });
      },
    );
    const records = await audits(active);
    expect(records.map((record) => [record.action, record.actor])).toEqual([
      ["insert", "user_42"],
      ["update", "user_42"],
    ]);
  } finally {
    await active.close();
  }
});
