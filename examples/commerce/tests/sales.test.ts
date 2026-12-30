/** Exercises the sales entities on a fresh database: the store filter, the order hook and audit trail, the sales view and the customer revenue report. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { sql } from "relkit/database";
import { createTestDatabase, type TestDatabase } from "@relkit/testing";
import { database as databaseService } from "../src/services/database/service.js";
import { customerRevenue } from "../src/services/sales/helpers/customer-revenue.js";

let open: TestDatabase<typeof databaseService>;
const north = { store: { storeId: "north" } } as const;
const south = { store: { storeId: "south" } } as const;

beforeAll(async () => {
  open = await createTestDatabase(databaseService);
  const all = open.context.withFilters({ store: false });
  const ada = await all.customers.insert({
    data: { storeId: "north", email: "ada@example.com", name: "Ada" },
  });
  const bo = await all.customers.insert({
    data: { storeId: "north", email: "bo@example.com", name: null },
  });
  const cy = await all.customers.insert({
    data: { storeId: "south", email: "cy@example.com", name: null },
  });
  const order = (customer: { id: number }, storeId: string, totalCents: number, paid = true) => ({
    customer: customer.id,
    storeId,
    totalCents,
    status: paid ? ("paid" as const) : ("pending" as const),
  });
  // One insert per order: `insertMany` is a bulk method, which runs no hook and writes no audit record.
  for (const data of [
    order(ada, "north", 2_500),
    order(ada, "north", 1_500),
    order(bo, "north", 4_000),
    order(bo, "north", 900, false),
    order(cy, "south", 9_900),
  ])
    await all.orders.insert({ data });
});
afterAll(() => open.close());

test("the store filter hides another store's rows and fails closed without params", async () => {
  expect(await open.context.withFilters(north).orders.count()).toBe(4);
  expect(await open.context.withFilters(south).customers.count()).toBe(1);
  expect(open.context.orders.findMany()).rejects.toMatchObject({ code: "RELKIT_DB_FILTER_PARAMS" });
});

test("the hook keeps an order in its store and its failed update writes nothing", async () => {
  const scoped = open.context.withFilters(north);
  const { id } = await scoped.orders.findOneOrFail({ where: { totalCents: 2_500 } });
  expect(scoped.orders.update({ where: { id }, data: { storeId: "south" } })).rejects.toMatchObject(
    { code: "RELKIT_DB_HOOK_FAILED" },
  );
  await scoped.orders.update({ where: { id }, data: { status: "cancelled" } });
  expect((await scoped.orders.findOneOrFail({ where: { id } })).storeId).toBe("north");
  await scoped.orders.update({ where: { id }, data: { status: "paid" } });
});

test("each order write is audited by key and field names, without values", async () => {
  const records = (await open.context.query(
    sql`select entity, action, key, fields from relkit_audit_records where action = 'update'`,
  )) as { entity: string; action: string; key: string; fields: string }[];
  expect(records).toHaveLength(2);
  expect(records.map(({ entity, fields }) => [entity, JSON.parse(fields)])).toEqual([
    ["Order", ["status"]],
    ["Order", ["status"]],
  ]);
  expect(JSON.parse(records[0]!.key)).toEqual({ id: expect.any(Number) });
  expect(JSON.stringify(records)).not.toContain("cancelled");
  const inserts = await open.context.query(
    sql`select count(*) as n from relkit_audit_records where action = 'insert' and entity = 'Order'`,
  );
  expect(inserts).toEqual([{ n: 5 }]);
});

test("the StoreSales view counts each store's orders and revenue by status", async () => {
  const rows = await open.context.storeSales.findMany({
    where: { storeId: "north" },
    orderBy: { status: "asc" },
  });
  expect(rows.map(({ status, orders, revenueCents }) => [status, orders, revenueCents])).toEqual([
    ["paid", 3, 8_000],
    ["pending", 1, 900],
  ]);
});

test("the customer revenue report groups a store's paid orders by customer", async () => {
  expect(await customerRevenue(open.context, "north")).toEqual([
    { email: "ada@example.com", orders: 2, revenueCents: 4_000 },
    { email: "bo@example.com", orders: 1, revenueCents: 4_000 },
  ]);
  expect(await customerRevenue(open.context, "north", 4_001)).toEqual([]);
  expect(await customerRevenue(open.context, "south")).toEqual([
    { email: "cy@example.com", orders: 1, revenueCents: 9_900 },
  ]);
});
