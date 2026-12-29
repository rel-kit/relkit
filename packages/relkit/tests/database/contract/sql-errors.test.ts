/**
 * The contract of `sql`, `raw` and `database.query`, and of database failures: each one reaches a
 * handler as a `DatabaseError` with a `RELKIT_DB_*` code, whose cause is a plain `Error` with the
 * driver's message. No class of the ORM beneath reaches application code.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import { DatabaseError, raw, sql } from "../../../src/database/index.js";
import { contractDatabase } from "./entities.js";
import { openContract, type ContractDatabase } from "./harness.js";
import { acme, seed, type ContractContext } from "./seed.js";

let open: ContractDatabase<typeof contractDatabase>;
let database: ContractContext;
let rows: Awaited<ReturnType<typeof seed>>;
beforeEach(async () => {
  open = await openContract(contractDatabase);
  database = open.database.withFilters(acme);
  rows = await seed(database);
});
afterEach(() => open.close());

/** Runs a call that must fail and returns the failure with its code. */
async function failure(run: () => Promise<unknown>): Promise<DatabaseError> {
  const error = await run().then(
    () => new Error("the call did not fail"),
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(DatabaseError);
  const coded = error as DatabaseError;
  expect(coded.message).not.toContain("RELKIT_");
  expect(coded.failure).toMatchObject({ code: coded.code, message: coded.message });
  // The cause is a plain error: its class is `Error`, whatever the driver or the ORM threw.
  if (coded.cause !== undefined) expect(Object.getPrototypeOf(coded.cause)).toBe(Error.prototype);
  return coded;
}

test("sql binds each value, raw inserts trusted text, and a nested statement is merged", async () => {
  const statement = sql`select total from ${raw("contract_orders")} where total > ${40} and ${sql`status = ${"paid"}`}`;
  expect(statement.text).toBe("select total from contract_orders where total > ? and status = ?");
  expect(statement.parameters).toEqual([40, "paid"]);
  expect(Object.isFrozen(statement)).toBe(true);
  expect(() => raw(1 as never)).toThrow(TypeError);
});

test("database.query returns plain rows and is not filtered", async () => {
  const result = await database.query(
    sql<{
      total: number;
    }>`select total from contract_orders where status = ${"paid"} order by total`,
  );
  // The tenant filter does not reach `database.query`: the other organization's order is there.
  expect(result.map((row) => Number(row.total))).toEqual([50, 100, 999]);
  expect(Object.getPrototypeOf(result[0])).toBe(Object.prototype);
  await expect(database.query("select 1" as never)).rejects.toThrow(TypeError);
});

test("a write through database.query rolls back with the invocation", async () => {
  await expect(
    open.invoke(async (invocation) => {
      await invocation.query(sql`update contract_customers set name = ${"changed"}`);
      const [row] = await invocation.query(
        sql<{ name: string }>`select name from contract_customers where id = ${rows.ada.id}`,
      );
      expect(row?.name).toBe("changed");
      throw new Error("the handler failed");
    }),
  ).rejects.toThrow("the handler failed");
  expect((await database.customers.findOneOrFail({ where: { id: rows.ada.id } })).name).toBe("Ada");
});

test("a unique key violation is RELKIT_DB_UNIQUE_VIOLATION", async () => {
  const error = await failure(() =>
    database.customers.insert({ data: { email: "ada@example.com" } }),
  );
  expect(error.code).toBe("RELKIT_DB_UNIQUE_VIOLATION");
  expect(error.entity).toBe("ContractCustomer");
  expect(error.message).toContain("ContractCustomer insert");
  // The message names no value of the row; the driver's message is on the cause.
  expect(error.message).not.toContain("ada@example.com");
  expect(error.cause?.message).toMatch(/unique/i);
  const updated = await failure(() =>
    database.customers.update({ where: { id: rows.bo.id }, data: { email: "ada@example.com" } }),
  );
  expect(updated.code).toBe("RELKIT_DB_UNIQUE_VIOLATION");
});

test("a foreign key, a check and a missing value each have their code", async () => {
  const foreign = await failure(() =>
    database.orders.insert({
      data: { customer: 9_999, organizationId: "acme", status: "open", total: 1 },
    }),
  );
  expect(foreign.code).toBe("RELKIT_DB_FOREIGN_KEY_VIOLATION");
  const check = await failure(() =>
    database.query(
      sql`insert into contract_orders (organization_id, status, total, customer_id) values (${"acme"}, ${"lost"}, ${1}, ${rows.ada.id})`,
    ),
  );
  expect(check.code).toBe("RELKIT_DB_CHECK_VIOLATION");
  const missing = await failure(() =>
    database.query(sql`insert into contract_customers (email) values (${null})`),
  );
  expect(missing.code).toBe("RELKIT_DB_NOT_NULL_VIOLATION");
  expect(missing.message).toContain("database.query");
});

test("any other refused statement is RELKIT_DB_STATEMENT_FAILED", async () => {
  // A value the field does not allow is refused before a statement runs, with the same code.
  const refused = await failure(() =>
    database.orders.insert({
      data: { customer: rows.ada.id, organizationId: "acme", status: "lost" as never, total: 1 },
    }),
  );
  expect(refused.code).toBe("RELKIT_DB_STATEMENT_FAILED");
  expect(refused.message).not.toContain("lost");
  const error = await failure(() => database.query(sql`select * from ${raw("no_such_table")}`));
  expect(error.code).toBe("RELKIT_DB_STATEMENT_FAILED");
  expect(error.cause?.message).toMatch(/no_such_table/);
});

test("a driver failure inside database.transaction is coded; the callback's own error is not", async () => {
  class Refused extends Error {}
  await expect(
    database.transaction(async () => {
      throw new Refused("refused by the application");
    }),
  ).rejects.toBeInstanceOf(Refused);
  const error = await failure(() =>
    database.transaction(async (tx) => {
      await tx.customers.insert({ data: { email: "new@example.com" } });
      await tx.customers.insert({ data: { email: "new@example.com" } });
    }),
  );
  expect(error.code).toBe("RELKIT_DB_UNIQUE_VIOLATION");
  expect(await database.customers.count({ where: { email: "new@example.com" } })).toBe(0);
});

test("findOneOrFail without a row is RELKIT_DB_NOT_FOUND", async () => {
  const error = await failure(() => database.customers.findOneOrFail({ where: { id: 9_999 } }));
  expect(error.code).toBe("RELKIT_DB_NOT_FOUND");
});
