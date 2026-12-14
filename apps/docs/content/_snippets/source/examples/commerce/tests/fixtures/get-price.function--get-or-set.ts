dependencies: { cache: ["orders.prices"] },

handler: async ({ sku }, context) => {
  const unitPriceCents = await context.cache.orders.prices.getOrSet({ sku }, async () => {
    // Runs on a cache miss. Replace the demo price with your database lookup.
    context.log.info("price.loaded", { sku });
    return 1_000;
  });

  return { sku, unitPriceCents };
},
