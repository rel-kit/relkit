/** Reports each customer's paid orders and revenue in one store, highest first. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { customerRevenue as customerRevenueImport } from "../helpers/customer-revenue.js";

export const customerRevenue = defineFunction({
  databaseAccess: "read",
  input: z.object({
    storeId: z.string().min(1),
    minimumCents: z.coerce.number().int().nonnegative().default(0),
  }),
  output: z.array(
    z.object({ email: z.string(), orders: z.number(), revenueCents: z.number().nullable() }),
  ),
  handler: ({ storeId, minimumCents }, context) =>
    customerRevenueImport(context.database, storeId, minimumCents),
});
