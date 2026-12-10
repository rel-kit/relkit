/**
 * A `where` holds only the operators RelKit declares: `FieldOperators` on a field, and `$and`, `$or`
 * and `$not`. Any other `$` key fails with `RELKIT_DB_WHERE_OPERATOR` before a statement runs, on
 * each path a condition reaches the database: a repository read or bulk write, a filter's `where`,
 * a read of a view, the query builder's `where` and a join condition.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  defineDatabase,
  defineEntity,
  defineView,
  queryBuilder,
  sql,
} from "../../../src/database/index.js";
import { Customer, Order, contractDatabase } from "./entities.js";
import { openContract, type ContractDatabase } from "./harness.js";
import { acme, seed } from "./seed.js";

const CODE = "RELKIT_DB_WHERE_OPERATOR";

let open: ContractDatabase<typeof contractDatabase>;
beforeEach(async () => {
  open = await openContract(contractDatabase);
  await seed(open.database.withFilters(acme));
});
afterEach(() => open.close());

/** The code a call throws, or undefined. */
const code = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
};

/** The code a call rejects with, or undefined. */
const rejected = async (run: () => Promise<unknown>) =>
  run().then(
    () => undefined,
    (error: { code?: string }) => error.code,
  );

/** Untyped conditions, as code that skips the types would pass them. */
const unknownField = { status: { $re: "^p" } } as never;
const unknownTop = { $nor: [{ status: "open" }] } as never;
const nestedInOr = { $or: [{ status: "paid" }, { total: { $mod: [2, 0] } }] } as never;
const nestedInNot = { $not: { total: { $size: 1 } } } as never;
const logicalOnField = { status: { $not: "open" } } as never;

test("a repository read refuses an undeclared operator", async () => {
  const orders = open.database.withFilters(acme).orders;
  for (const where of [unknownField, unknownTop, nestedInOr, nestedInNot, logicalOnField]) {
    expect(await rejected(() => orders.findMany({ where }))).toBe(CODE);
    expect(await rejected(() => orders.findOne({ where }))).toBe(CODE);
    expect(await rejected(() => orders.count({ where }))).toBe(CODE);
    expect(await rejected(() => orders.findMany({ where, page: 1 }))).toBe(CODE);
  }
});

test("a bulk write refuses an undeclared operator and writes nothing", async () => {
  const orders = open.database.withFilters(acme).orders;
  expect(await rejected(() => orders.updateMany({ where: unknownField, data: { total: 0 } }))).toBe(
    CODE,
  );
  expect(await rejected(() => orders.deleteMany({ where: nestedInOr }))).toBe(CODE);
  expect(await orders.count({ where: { total: 0 } })).toBe(0);
  expect(await orders.count()).toBe(4);
});

test("the declared operators still read", async () => {
  const orders = open.database.withFilters(acme).orders;
  const where = {
    total: { $gte: 50, $lt: 1000 },
    status: { $in: ["open", "paid"], $ne: "cancelled" },
    $or: [{ note: { $exists: false } }, { note: null }],
    $not: { status: { $eq: "open" } },
  } as const;
  expect(await orders.count({ where })).toBeGreaterThan(0);
});

test("the query builder refuses one in where and in a join condition", () => {
  const db = open.database.withFilters(acme);
  expect(code(() => queryBuilder(db, Order).where(unknownField))).toBe(CODE);
  expect(code(() => queryBuilder(db, Order).where(unknownTop))).toBe(CODE);
  expect(code(() => queryBuilder(db, Customer).join("orders", unknownField))).toBe(CODE);
  expect(code(() => queryBuilder(db, Customer).leftJoin("orders", nestedInOr))).toBe(CODE);
});

test("a filter's where refuses one: an object when the entity is defined", () => {
  const define = () =>
    defineEntity("BadFilter", (t) => ({ id: t.id(), status: t.string() }), {
      filters: { live: { where: { status: { $re: "^l" } } as never, enabled: true } },
    });
  expect(code(define)).toBe(CODE);
});

const Ticket = defineEntity("WhereTicket", (t) => ({ id: t.id(), status: t.string() }), {
  filters: {
    matching: {
      where: (params: { pattern: string }) => ({ status: { $re: params.pattern } }) as never,
    },
  },
});
const OpenTicket = defineView("WhereOpenTicket", (t) => ({ id: t.integer(), status: t.string() }), {
  query: sql`select id, status from where_tickets where status = 'open'`,
  reads: [Ticket],
});
const ticketDatabase = defineDatabase({
  entities: { tickets: Ticket, openTickets: OpenTicket },
  default: true,
});

test("a callback filter's where and a read of a view refuse one", async () => {
  const tickets = await openContract(ticketDatabase);
  try {
    await tickets.database.tickets.insert({ data: { status: "open" } });
    const matching = tickets.database.withFilters({ matching: { pattern: "^o" } });
    expect(await rejected(() => matching.tickets.findMany())).toBe(CODE);
    expect(code(() => queryBuilder(matching, Ticket))).toBe(CODE);
    expect(await tickets.database.openTickets.count()).toBe(1);
    expect(
      await rejected(() => tickets.database.openTickets.findMany({ where: unknownField })),
    ).toBe(CODE);
  } finally {
    await tickets.close();
  }
});
