/** The customer revenue report: one query builder query over a store's orders. */
import { count, queryBuilder, sum } from "relkit/database";
import { Order } from "../../database/entities/order.entity.js";

/** A database that scopes itself to a store: a function's `context.database`, read-only or not. */
interface StoreScoped {
  withFilters(filters: { readonly store: { readonly storeId: string } }): object;
}

/**
 * Each customer's paid orders and revenue in one store, highest revenue first. The `store` filter
 * of the order and of the joined customer keeps other stores' rows out.
 * @param database - The invocation's database.
 * @param storeId - The store to report on.
 * @param minimumCents - Leaves out customers who spent less.
 * @returns One row per customer.
 */
// #region report
export function customerRevenue(database: StoreScoped, storeId: string, minimumCents = 0) {
  return queryBuilder(database.withFilters({ store: { storeId } }), Order)
    .join("customer")
    .where({ status: "paid" })
    .select({ email: "customer.email", orders: count(), revenueCents: sum("totalCents") })
    .groupBy("customer.email")
    .having({ revenueCents: { $gte: minimumCents } })
    .orderBy([{ revenueCents: "desc" }, { email: "asc" }])
    .all();
}
// #endregion report
