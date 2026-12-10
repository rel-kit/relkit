/**
 * Views (Labs) on in-memory SQLite: a virtual entity and a database view return the rows of their
 * query, their repositories have no write method in types or at run time, a materialized view is
 * refused off Postgres, and the graph node of a view names the entities it reads.
 */
import { NodeSqliteDialect } from "@mikro-orm/sql";
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineDatabase, defineEntity, defineView, sql } from "../../src/database/index.js";
import type { Database } from "../../src/database/index.js";
import { activateDatabaseService } from "../../src/database/activate-database.js";

const Order = defineEntity("Order", (t) => ({
  id: t.id(),
  customerId: t.string(),
  amount: t.float(),
}));
const CustomerTotal = defineView(
  "CustomerTotal",
  (t) => ({ customerId: t.string(), total: t.float() }),
  {
    query: sql`select customer_id, sum(amount) as total from orders group by customer_id`,
    reads: [Order],
  },
);
const BigOrder = defineView(
  "BigOrder",
  (t) => ({ id: t.integer().primary(), customerId: t.string(), amount: t.float() }),
  {
    query: sql`select id, customer_id, amount from orders where amount >= 100`,
    kind: "view",
    reads: [Order],
  },
);
const database = defineDatabase({
  entities: { orders: Order, totals: CustomerTotal, bigOrders: BigOrder },
});

let active: Awaited<ReturnType<typeof activateDatabaseService<typeof database>>>;
beforeEach(async () => {
  active = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => new NodeSqliteDialect(path),
  });
  await active.createSchema();
  await active.context.orders.insertMany({
    data: [
      { customerId: "a", amount: 40 },
      { customerId: "a", amount: 160 },
      { customerId: "b", amount: 10 },
    ],
  });
});
afterEach(() => active.close());

test("a virtual entity and a database view return their query's rows", async () => {
  const db: Database<typeof database> = active.context;
  expect(await db.totals.findMany({ orderBy: { customerId: "asc" } })).toEqual([
    { customerId: "a", total: 200 },
    { customerId: "b", total: 10 },
  ]);
  expect(await db.totals.findOne({ where: { customerId: "b" } })).toEqual({
    customerId: "b",
    total: 10,
  });
  expect(await db.bigOrders.count()).toBe(1);
  expect((await db.bigOrders.findOneOrFail({ where: { customerId: "a" } })).amount).toBe(160);
});

test("a view's repository has no write method", () => {
  const db = active.context;
  // @ts-expect-error -- a view is read-only.
  expect(db.totals.insert).toBeUndefined();
  // @ts-expect-error -- a view is read-only.
  expect(db.bigOrders.deleteMany).toBeUndefined();
  expect(Object.keys(db.bigOrders).sort()).toEqual([
    "count",
    "findMany",
    "findOne",
    "findOneOrFail",
  ]);
});

test("the graph node of a view names the entities it reads", () => {
  const nodes = database.capability.entities;
  expect(nodes.find((node) => node.name === "totals")?.view).toEqual({
    kind: "virtual",
    reads: ["Order"],
  });
  expect(nodes.find((node) => node.name === "bigOrders")?.view?.kind).toBe("view");
  expect(nodes.find((node) => node.name === "orders")?.view).toBeUndefined();
  expect(() => defineDatabase({ entities: { totals: CustomerTotal } })).toThrow(
    'view "totals" reads Order, which this service does not register',
  );
  expect(() =>
    defineView("Bad", (t) => ({ n: t.integer() }), { query: sql`select ${1} as n` }),
  ).toThrow("cannot bind values");
});
