/**
 * Type fixtures of `defineDatabase` and `Database<S>`: entities become typed repositories with
 * their `extend` methods, a replacement must keep the built-in signature, removed options
 * are type errors, and the write keys of `update`, `delete` and `upsert` are checked.
 */
import { defineDatabase, defineEntity, type Database, type Row } from "relkit/database";

type Equal<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false;
const expectType = <T extends true>(): T => true as T;

const Order = defineEntity(
  "Order",
  (t) => ({
    id: t.id(),
    number: t.string().unique(),
    status: t.enum(["open", "shipped"]).default("open"),
  }),
  {
    extend: (repo) => ({
      open: () => repo.findMany({ where: { status: "open" } }),
      findOne: async (args) => {
        const order = await repo.findOne(args);
        return order?.status === "shipped" ? null : order;
      },
    }),
  },
);
const Note = defineEntity("Note", (t) => ({ id: t.id("uuid"), body: t.text() }));

const service = defineDatabase({
  entities: { orders: Order, notes: Note },
  default: true,
  extend: { notes: (repo) => ({ latest: () => repo.findMany({ limit: 1 }) }) },
});
declare const database: Database<typeof service>;

expectType<Equal<Awaited<ReturnType<typeof database.orders.open>>, Row<typeof Order>[]>>();
expectType<Equal<Awaited<ReturnType<typeof database.notes.latest>>, Row<typeof Note>[]>>();
expectType<Equal<Awaited<ReturnType<typeof database.orders.findOne>>, Row<typeof Order> | null>>();
void database.transaction(async (tx) => tx.orders.open());

// @ts-expect-error -- status is not a unique key of Order.
void database.orders.update({ where: { status: "open" }, data: { status: "shipped" } });
// @ts-expect-error -- the primary key cannot be updated.
void database.orders.update({ where: { id: 1 }, data: { id: 2 } });
// @ts-expect-error -- a wrong field type.
void database.orders.insert({ data: { number: 1 } });
// @ts-expect-error -- a missing required field.
void database.orders.insert({ data: {} });
void database.orders.upsert({
  where: { number: "A1" },
  create: { number: "A1" },
  update: { status: "shipped" },
});
// @ts-expect-error -- an added method's argument is checked.
void database.orders.open(1);

// A replacement with another signature does not type-check.
defineEntity("Bad", (t) => ({ id: t.id() }), {
  // @ts-expect-error -- findOne must keep the built-in arguments and result.
  extend: () => ({ findOne: (id: number) => Promise.resolve(id) }),
});
// The removed options name what replaced them.
// @ts-expect-error -- client is removed: the service opens from its `database` entry.
defineDatabase({ entities: { notes: Note }, client: () => ({}) });
// @ts-expect-error -- overrides is removed: replace a method in extend.
defineDatabase({ entities: { notes: Note }, overrides: {} });

// context.databases.<name> is the service's database, typed from its entities.
import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";
export const listOpen = defineFunction({
  input: z.object({}),
  output: z.array(z.object({ id: z.number(), number: z.string() })),
  dependencies: { databases: { orders: service } },
  handler: async (_input, { databases }) => {
    const rows = await databases.orders.orders.open();
    // @ts-expect-error -- a repository the service does not register.
    void databases.orders.invoices;
    return rows.map(({ id, number }) => ({ id, number }));
  },
});

// Pagination: an added method passes Pagination on, and a replaced findMany keeps both forms.
import type { Page, Pagination } from "relkit/database";
const Invoice = defineEntity("Invoice", (t) => ({ id: t.id(), status: t.string() }), {
  extend: (repo) => ({
    open: (pagination: Pagination) => repo.findMany({ where: { status: "open" }, ...pagination }),
    findMany: async (args) => repo.findMany(args),
  }),
});
const billing = defineDatabase({ entities: { invoices: Invoice } });
declare const billingDb: Database<typeof billing>;
expectType<
  Equal<
    Awaited<ReturnType<typeof billingDb.invoices.open>>,
    Page<typeof Invoice, Row<typeof Invoice>>
  >
>();
void billingDb.invoices.findMany({ page: 2 }).then((page) => page.rows.map((row) => row.status));
void billingDb.invoices.findMany({ limit: 5 }).then((rows) => rows.map((row) => row.status));

// findNearest takes a t.vector field and returns rows with `distance`.
const Passage = defineEntity(
  "Passage",
  (t) => ({ id: t.id(), body: t.text(), embedding: t.vector(3).nullable() }),
  { indexes: [{ on: "embedding", type: "vector", distance: "cosine" }] },
);
const passages = defineDatabase({ entities: { passages: Passage } });
declare const search: Database<typeof passages>;
const nearest = search.passages.findNearest({ field: "embedding", to: [1, 2, 3], limit: 2 });
expectType<Equal<Awaited<typeof nearest>[number]["distance"], number>>();
expectType<Equal<Awaited<typeof nearest>[number]["body"], string>>();
// @ts-expect-error findNearest takes a vector field, not a text field
void search.passages.findNearest({ field: "body", to: [1, 2, 3] });
defineEntity("Bad", (t) => ({ id: t.id(), v: t.vector(3) }), {
  // @ts-expect-error a vector index is on a field of the entity
  indexes: [{ on: "w", type: "vector", distance: "l2" }],
});
