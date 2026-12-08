/** The rows the contract tests read: three customers and five orders of two organizations. */
import type { Database } from "../../../src/database/index.js";
import type { contractDatabase } from "./entities.js";

/** The contract database's context. */
export type ContractContext = Database<typeof contractDatabase>;

/** The tenant params of the organization most tests read as. */
export const acme = { tenant: { organizationId: "acme" } } as const;

/**
 * Inserts the contract rows.
 * @param database - The contract database.
 * @returns The three customers, by name.
 */
export async function seed(database: ContractContext) {
  const ada = await database.customers.insert({
    data: { email: "ada@example.com", name: "Ada", tier: "paid" },
  });
  const bo = await database.customers.insert({ data: { email: "bo@example.com", name: "Bo" } });
  const cy = await database.customers.insert({
    data: { email: "cy@example.org", name: null, active: false },
  });
  const order = (
    customer: { readonly id: number },
    organizationId: string,
    status: "open" | "paid" | "cancelled",
    total: number,
    quantity = 1,
  ) => ({ customer: customer.id, organizationId, status, total, quantity });
  await database.orders.insertMany({
    data: [
      order(ada, "acme", "paid", 100, 2),
      order(ada, "acme", "paid", 50),
      order(ada, "acme", "open", 30),
      order(bo, "acme", "cancelled", 70, 3),
      order(bo, "globex", "paid", 999),
    ],
  });
  return { ada, bo, cy };
}
