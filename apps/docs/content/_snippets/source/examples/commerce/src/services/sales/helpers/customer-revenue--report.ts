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
