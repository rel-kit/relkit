export const rateLimits = defineCache({
  id: "orders.rate-limits",
  connection: "timeline",
  key: z.string(),
  value: z.number().int().nonnegative(),
});
