/**
 * The contract of what a repository takes and returns: every `where` operator, `$and`, `$or` and
 * `$not`, `null` and `undefined`, ordering, relation loading with `populate`, and rows that are
 * plain objects. These shapes are RelKit's: a release that changes the ORM beneath must keep each.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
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

const emails = async (where: Parameters<ContractContext["customers"]["findMany"]>[0]) =>
  (await database.customers.findMany({ ...where, orderBy: { email: "asc" } })).map(
    (row) => row.email,
  );
const totals = async (
  where: NonNullable<Parameters<ContractContext["orders"]["count"]>[0]>["where"],
) =>
  (await database.orders.findMany({ where: where!, orderBy: { total: "asc" } })).map(
    (row) => row.total,
  );

test("equality, null and undefined", async () => {
  expect(await emails({ where: { email: "bo@example.com" } })).toEqual(["bo@example.com"]);
  expect(await emails({ where: { name: null } })).toEqual(["cy@example.org"]);
  // An undefined value is dropped: the filter selects every row.
  expect(await emails({ where: { name: undefined } })).toHaveLength(3);
});

test("each comparison operator", async () => {
  expect(await totals({ total: { $eq: 50 } })).toEqual([50]);
  expect(await totals({ total: { $ne: 50 } })).toEqual([30, 70, 100]);
  expect(await totals({ total: { $in: [30, 100, 999] } })).toEqual([30, 100]);
  expect(await totals({ total: { $nin: [30, 100] } })).toEqual([50, 70]);
  expect(await totals({ total: { $gt: 50 } })).toEqual([70, 100]);
  expect(await totals({ total: { $gte: 50 } })).toEqual([50, 70, 100]);
  expect(await totals({ total: { $lt: 50 } })).toEqual([30]);
  expect(await totals({ total: { $lte: 50 } })).toEqual([30, 50]);
  expect(await emails({ where: { email: { $like: "%@example.com" } } })).toEqual([
    "ada@example.com",
    "bo@example.com",
  ]);
  expect(await emails({ where: { name: { $ne: null } } })).toEqual([
    "ada@example.com",
    "bo@example.com",
  ]);
});

test("$and, $or and $not", async () => {
  expect(await totals({ $and: [{ status: "paid" }, { total: { $gt: 50 } }] })).toEqual([100]);
  expect(await totals({ $or: [{ status: "open" }, { status: "cancelled" }] })).toEqual([30, 70]);
  expect(await totals({ $not: { status: "paid" } })).toEqual([30, 70]);
  expect(await totals({ status: "paid", $or: [{ total: 50 }, { total: 30 }] })).toEqual([50]);
});

test("ordering, limit and offset", async () => {
  const ordered = await database.orders.findMany({
    orderBy: [{ status: "asc" }, { total: "desc" }],
  });
  expect(ordered.map((row) => [row.status, row.total])).toEqual([
    ["cancelled", 70],
    ["open", 30],
    ["paid", 100],
    ["paid", 50],
  ]);
  const page = await database.orders.findMany({ orderBy: { total: "desc" }, limit: 2, offset: 1 });
  expect(page.map((row) => row.total)).toEqual([70, 50]);
  expect(await database.orders.count({ where: { status: "paid" } })).toBe(2);
});

test("rows are plain objects; a relation holds its key until it is populated", async () => {
  const order = await database.orders.findOneOrFail({ where: { total: 100 } });
  expect(Object.getPrototypeOf(order)).toBe(Object.prototype);
  expect(order).toMatchObject({ customer: rows.ada.id, organizationId: "acme", quantity: 2 });
  expect(JSON.parse(JSON.stringify(order))).toMatchObject({ total: 100, status: "paid" });
  const customer = await database.customers.findOneOrFail({ where: { id: rows.ada.id } });
  expect(customer.createdAt).toBeInstanceOf(Date);
  expect(customer.active).toBe(true);
  expect(Object.getPrototypeOf(customer)).toBe(Object.prototype);
});

test("populate loads a relation in both directions", async () => {
  const order = await database.orders.findOneOrFail({
    where: { total: 70 },
    populate: ["customer"],
  });
  expect(order.customer).toMatchObject({ id: rows.bo.id, email: "bo@example.com" });
  expect(Object.getPrototypeOf(order.customer)).toBe(Object.prototype);
  const customer = await database.customers.findOneOrFail({
    where: { id: rows.ada.id },
    populate: ["orders"],
  });
  expect(Array.isArray(customer.orders)).toBe(true);
  expect(customer.orders.map((row) => row.total).sort((a, b) => a - b)).toEqual([30, 50, 100]);
  expect(Object.getPrototypeOf(customer.orders[0])).toBe(Object.prototype);
});
