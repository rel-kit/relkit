const prices = { get: async ({ sku }: { sku: string }) => (sku === "tea" ? 700 : undefined) };
const price = await invokeFunction(
  getPrice,
  { sku: "tea" },
  { clients: { cache: { orders: { prices } } } },
);
