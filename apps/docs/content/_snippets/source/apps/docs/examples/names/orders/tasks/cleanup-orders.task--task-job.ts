export const cleanupOrders = defineTask({
  version: "1",
  input: z.object({ before: z.string() }),
  output: z.object({ removed: z.number().int().nonnegative() }),
  job: {
    schedules: [
      { id: "dailyCleanup", cron: "0 0 * * *", timezone: "UTC", input: { before: "30 days ago" } },
    ],
  },
  handler: async () => ({ removed: 0 }),
});
