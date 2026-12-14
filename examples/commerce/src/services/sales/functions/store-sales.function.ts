/** Reads one store's order count and revenue by status from the `StoreSales` view. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const storeSales = defineFunction({
  databaseAccess: "read",
  input: z.object({ storeId: z.string().min(1) }),
  output: z.array(z.object({ status: z.string(), orders: z.number(), revenueCents: z.number() })),
  handler: async ({ storeId }, context) => {
    const rows = await context.database.storeSales.findMany({
      where: { storeId },
      orderBy: { status: "asc" },
    });
    return rows.map(({ status, orders, revenueCents }) => ({ status, orders, revenueCents }));
  },
});
