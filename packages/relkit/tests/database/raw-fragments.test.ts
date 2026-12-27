/**
 * The order and the conditions of a statement survive a garbage collection while it is built.
 * Without `keepRawFragments`, MikroORM forgets them on Bun: a query returns the wrong rows, and a
 * write whose only condition is inside a JSON field changes every row. Node has no such
 * collection, so there the tests only state the result.
 */
import { AbstractSqlDriver, QueryBuilder } from "@mikro-orm/sql";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { count, queryBuilder } from "../../src/database/index.js";
import { Order, contractDatabase } from "./contract/entities.js";
import { openContract, type ContractDatabase } from "./contract/harness.js";
import { acme, seed, type ContractContext } from "./contract/seed.js";

const { Bun } = globalThis as { readonly Bun?: { readonly gc: (force: boolean) => void } };

/** Collects garbage each time a method is entered, before it runs. */
function collectBefore(target: object, method: string) {
  const prototype = target as Record<string, (...args: unknown[]) => unknown>;
  const original = prototype[method]!;
  return vi.spyOn(prototype, method).mockImplementation(function (this: unknown, ...args) {
    Bun?.gc(true);
    return original.apply(this, args);
  });
}

let open: ContractDatabase<typeof contractDatabase>;
let database: ContractContext;
beforeEach(async () => {
  open = await openContract(contractDatabase);
  // Without the tenant filter, a lost condition leaves a write with no condition at all.
  database = open.database.withFilters({ tenant: false });
  await seed(open.database.withFilters(acme));
  await database.orders.updateMany({ where: { total: 100 }, data: { details: { gift: true } } });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await open.close();
});

test("rows keep their order", async () => {
  // `limit` is the last step of a query, after its order and its conditions.
  const limit = collectBefore(QueryBuilder.prototype, "limit");
  const rows = await queryBuilder(database, Order).orderBy({ total: "asc" }).limit(3).all();
  expect(rows.map((row) => row.total)).toEqual([30, 50, 70]);
  expect(limit).toHaveBeenCalled();
});

test("groups keep their condition, and its parameters", async () => {
  const limit = collectBefore(QueryBuilder.prototype, "limit");
  const groups = await queryBuilder(database, Order)
    .select({ status: "status", orders: count() })
    .groupBy("status")
    .having({ orders: { $gt: 1, $lt: 9 } })
    .limit(10)
    .all();
  expect(groups).toEqual([{ status: "paid", orders: 3 }]);
  expect(limit).toHaveBeenCalled();
});

test("a condition inside a JSON field limits the rows a query returns", async () => {
  const find = collectBefore(AbstractSqlDriver.prototype, "find");
  const rows = await database.orders.findMany({ where: { details: { gift: true } } });
  expect(rows.map((row) => row.total)).toEqual([100]);
  expect(find).toHaveBeenCalled();
});

test("a condition inside a JSON field limits the rows a write changes", async () => {
  const update = collectBefore(AbstractSqlDriver.prototype, "nativeUpdate");
  const where = { details: { gift: true } };
  expect(await database.orders.updateMany({ where, data: { quantity: 9 } })).toBe(1);
  expect(update).toHaveBeenCalled();
});

test("a condition inside a JSON field limits the rows a write deletes", async () => {
  const remove = collectBefore(AbstractSqlDriver.prototype, "nativeDelete");
  expect(await database.orders.deleteMany({ where: { details: { gift: true } } })).toBe(1);
  expect(await database.orders.count()).toBe(4);
  expect(remove).toHaveBeenCalled();
});
