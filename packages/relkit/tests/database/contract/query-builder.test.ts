/**
 * The contract of the query builder: each method and each aggregate helper, the rows it returns
 * and their types. The rows are the seed's organization `acme`, read with its tenant filter.
 */
import { afterEach, beforeEach, expect, expectTypeOf, test } from "vitest";
import { avg, count, max, min, queryBuilder, sum } from "../../../src/database/index.js";
import { Customer, Order, contractDatabase } from "./entities.js";
import { openContract, type ContractDatabase } from "./harness.js";
import { acme, seed, type ContractContext } from "./seed.js";

let open: ContractDatabase<typeof contractDatabase>;
let database: ContractContext;
beforeEach(async () => {
  open = await openContract(contractDatabase);
  database = open.database.withFilters(acme);
  await seed(database);
});
afterEach(() => open.close());

const orders = () => queryBuilder(database, Order);
const customers = () => queryBuilder(database, Customer);

test("without select, all returns the entity's rows as a repository does", async () => {
  const rows = await orders().orderBy({ total: "asc" }).all();
  expect(rows).toEqual(await database.orders.findMany({ orderBy: { total: "asc" } }));
  expectTypeOf(rows[0]!.customer).toEqualTypeOf<number>();
});

test("select returns the output names with the fields' types", async () => {
  const rows = await customers()
    .select({ email: "email", active: "active", tier: "tier" })
    .orderBy({ email: "asc" })
    .all();
  expect(rows).toEqual([
    { email: "ada@example.com", active: true, tier: "paid" },
    { email: "bo@example.com", active: true, tier: "free" },
    { email: "cy@example.org", active: false, tier: "free" },
  ]);
  expectTypeOf(rows[0]!).toEqualTypeOf<{
    email: string;
    active: boolean;
    tier: "free" | "paid";
  }>();
});

test("where takes the repositories' shape, and a second where adds with and", async () => {
  expect(await orders().where({ status: "paid" }).count()).toBe(2);
  const big = await orders()
    .where({ status: "paid" })
    .where({ total: { $gt: 60 } })
    .select({ total: "total" })
    .all();
  expect(big).toEqual([{ total: 100 }]);
  expect(
    await orders()
      .where({ $or: [{ total: 30 }, { total: 70 }] })
      .count(),
  ).toBe(2);
});

test("groupBy with sum and count: revenue and orders per status", async () => {
  const rows = await orders()
    .select({ status: "status", revenue: sum("total"), orders: count() })
    .groupBy("status")
    // Not by `status`: MySQL orders an enum column by its declared order, the others by its text.
    .orderBy({ revenue: "asc" })
    .all();
  expect(rows).toEqual([
    { status: "open", revenue: 30, orders: 1 },
    { status: "cancelled", revenue: 70, orders: 1 },
    { status: "paid", revenue: 150, orders: 2 },
  ]);
  expectTypeOf(rows[0]!.revenue).toEqualTypeOf<number | null>();
  expectTypeOf(rows[0]!.orders).toEqualTypeOf<number>();
});

test("join reads a field of the related entity, and its where keeps matching rows", async () => {
  const rows = await orders()
    .join("customer")
    .select({ tier: "customer.tier", revenue: sum("total") })
    .groupBy("customer.tier")
    .orderBy({ tier: "asc" })
    .all();
  expect(rows).toEqual([
    { tier: "free", revenue: 70 },
    { tier: "paid", revenue: 180 },
  ]);
  expect(await orders().join("customer", { tier: "paid" }).count()).toBe(3);
  // Without select a join only filters.
  expect(await orders().join("customer", { email: "bo@example.com" }).all()).toHaveLength(1);
});

test("leftJoin keeps a row without a related row", async () => {
  const rows = await customers()
    .leftJoin("orders", { status: "paid" })
    .select({ email: "email", paid: count("orders.id"), last: max("orders.total") })
    .groupBy("email")
    .orderBy({ email: "asc" })
    .all();
  expect(rows).toEqual([
    { email: "ada@example.com", paid: 2, last: 100 },
    { email: "bo@example.com", paid: 0, last: null },
    { email: "cy@example.org", paid: 0, last: null },
  ]);
  expectTypeOf(rows[0]!.last).toEqualTypeOf<number | null>();
});

test("having keeps the groups whose selected values match", async () => {
  const query = customers()
    .join("orders")
    .select({ email: "email", spent: sum("orders.total") })
    .groupBy("email")
    .having({ spent: { $gt: 60 } })
    .orderBy({ spent: "desc" });
  expect(await query.all()).toEqual([
    { email: "ada@example.com", spent: 180 },
    { email: "bo@example.com", spent: 70 },
  ]);
  expect(await query.having({ spent: { $gte: 100 } }).all()).toEqual([
    { email: "ada@example.com", spent: 180 },
  ]);
});

test("orderBy, limit and offset page the rows, and count ignores them", async () => {
  const page = orders().orderBy({ total: "desc" }).select({ total: "total" }).limit(2).offset(1);
  expect(await page.all()).toEqual([{ total: 70 }, { total: 50 }]);
  expect(await page.count()).toBe(4);
  expect(
    await orders()
      .orderBy([{ quantity: "asc" }, { total: "asc" }])
      .select({ total: "total" })
      .limit(2)
      .all(),
  ).toEqual([{ total: 30 }, { total: 50 }]);
});

test("one returns the first row, or null", async () => {
  const totals = await orders()
    .select({
      orders: count(),
      average: avg("total"),
      smallest: min("total"),
      largest: max("total"),
    })
    .one();
  expect(totals).toEqual({ orders: 4, average: 62.5, smallest: 30, largest: 100 });
  expect(
    await orders()
      .where({ total: { $gt: 5000 } })
      .one(),
  ).toBeNull();
  expect(
    await orders()
      .where({ total: { $gt: 5000 } })
      .select({ s: sum("total") })
      .one(),
  ).toEqual({
    s: null,
  });
});

test("count of a grouped query is the number of groups", async () => {
  expect(await orders().select({ status: "status" }).groupBy("status").count()).toBe(3);
});

test("a name the entity does not hold, or a relation not joined, is refused before any statement", () => {
  // @ts-expect-error: not a field of the entity
  expect(() => orders().select({ x: "missing" })).toThrow(TypeError);
  // @ts-expect-error: the relation is not joined
  expect(() => orders().select({ tier: "customer.tier" })).toThrow(TypeError);
  // @ts-expect-error: not a relation
  expect(() => orders().join("total")).toThrow(TypeError);
  const selected = orders().select({ s: sum("total") });
  // @ts-expect-error: having names an output select does not return
  expect(() => selected.having({ other: 1 })).toThrow(TypeError);
  expect(() => orders().limit(0)).toThrow(TypeError);
});
