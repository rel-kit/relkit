/**
 * The entities of the database contract tests: an application's view of `relkit/database`, with
 * every field kind a SQL database stores, a relation in both directions and a tenant filter.
 */
import { defineDatabase, defineEntity } from "../../../src/database/index.js";

export const Customer = defineEntity("ContractCustomer", (t) => ({
  id: t.id(),
  email: t.string().unique(),
  name: t.string({ length: 120 }).nullable(),
  active: t.boolean().default(true),
  tier: t.enum(["free", "paid"]).default("free"),
  orders: () => t.hasMany(Order, "customer"),
  ...t.timestamps(),
}));

export const Order = defineEntity(
  "ContractOrder",
  (t) => ({
    id: t.id(),
    organizationId: t.string(),
    status: t.enum(["open", "paid", "cancelled"]),
    total: t.integer(),
    quantity: t.integer().default(1),
    rate: t.float().nullable(),
    amount: t.decimal().nullable(),
    serial: t.bigint().nullable(),
    note: t.text().nullable(),
    reference: t.uuid().nullable(),
    details: t.json<{ readonly gift: boolean }>().nullable(),
    placedOn: t.date().nullable(),
    placedAt: t.datetime().nullable(),
    customer: () => t.belongsTo(Customer),
  }),
  {
    filters: {
      tenant: {
        where: (params: { organizationId: string }) => ({ organizationId: params.organizationId }),
        enabled: true,
      },
    },
  },
);

export const contractDatabase = defineDatabase({
  entities: { customers: Customer, orders: Order },
  default: true,
});
