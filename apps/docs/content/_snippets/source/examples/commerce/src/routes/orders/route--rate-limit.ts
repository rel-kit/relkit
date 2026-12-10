POST: {
  member: "createOrder",
  rateLimit: {
    limit: 20,
    windowMs: 60_000,
    key: http.header("x-customer-email"),
    store: {
      ref: { kind: "cache", id: "orders.rate-limits" },
      key: z.string(),
      value: z.number().int().nonnegative(),
    },
  },
},
