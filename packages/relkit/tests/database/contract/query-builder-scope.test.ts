/**
 * The query builder's scope: the tenant filter of the entity and of a joined entity hides another
 * tenant's rows and fails closed without params, a query runs in the invocation's transaction, and
 * an entity of a `mongo()` entry does not type-check.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineEntity, queryBuilder, sum } from "../../../src/database/index.js";
import { Customer, Order, contractDatabase } from "./entities.js";
import { openContract, type ContractDatabase } from "./harness.js";
import { acme, seed } from "./seed.js";

let open: ContractDatabase<typeof contractDatabase>;
beforeEach(async () => {
  open = await openContract(contractDatabase);
  await seed(open.database.withFilters(acme));
});
afterEach(() => open.close());

const code = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
};

test("the tenant filter hides another tenant's rows, joined rows included", async () => {
  const acmeDb = open.database.withFilters(acme);
  const globex = open.database.withFilters({ tenant: { organizationId: "globex" } });
  expect(await queryBuilder(acmeDb, Order).count()).toBe(4);
  expect(
    await queryBuilder(globex, Order)
      .select({ total: sum("total") })
      .one(),
  ).toEqual({
    total: 999,
  });
  // bo's paid order belongs to globex: joined through acme, it is hidden.
  const bo = await queryBuilder(acmeDb, Customer)
    .join("orders")
    .where({ email: "bo@example.com" })
    .select({ spent: sum("orders.total") })
    .one();
  expect(bo).toEqual({ spent: 70 });
  // Turning the filter off reads every tenant.
  expect(await queryBuilder(open.database.withFilters({ tenant: false }), Order).count()).toBe(5);
});

test("an enabled filter without params fails closed before any statement", () => {
  expect(code(() => queryBuilder(open.database, Order))).toBe("RELKIT_DB_FILTER_PARAMS");
  expect(code(() => queryBuilder(open.database, Customer).leftJoin("orders"))).toBe(
    "RELKIT_DB_FILTER_PARAMS",
  );
});

test("a query sees the invocation's write and rolls back with it", async () => {
  const failure = await open
    .invoke(async (database) => {
      const scoped = database.withFilters(acme);
      const { id } = await scoped.customers.findOneOrFail({ where: { email: "ada@example.com" } });
      await scoped.orders.insert({
        data: { customer: id, organizationId: "acme", status: "paid", total: 1 },
      });
      expect(await queryBuilder(scoped, Order).count()).toBe(5);
      await scoped.transaction(async (tx) => {
        await tx.orders.insert({
          data: { customer: id, organizationId: "acme", status: "open", total: 2 },
        });
        expect(
          await queryBuilder(tx, Order)
            .select({ total: sum("total") })
            .one(),
        ).toEqual({
          total: 253,
        });
      });
      throw new Error("roll back");
    })
    .catch((error: Error) => error.message);
  expect(failure).toBe("roll back");
  expect(await queryBuilder(open.database.withFilters(acme), Order).count()).toBe(4);
});

test("an entity of a mongo() entry is a type error", () => {
  const Note = defineEntity("ContractNote", (t) => ({ id: t.id("objectId"), title: t.string() }));
  // @ts-expect-error: MongoDB has no SQL query builder
  expect(() => queryBuilder(open.database, Note)).toThrow(TypeError);
});
