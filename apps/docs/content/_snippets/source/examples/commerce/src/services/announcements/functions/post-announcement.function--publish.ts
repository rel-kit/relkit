const postAnnouncement = defineFunction({
  input: z.object({ message: z.string().min(1) }),
  output: z.object({ accepted: z.literal(true) }),
  dependencies: { channels: { announcements } },
  handler: async ({ message }, context) => {
    await context.channels.announcements.trigger({}, "posted", {
      message,
      postedAt: new Date().toISOString(),
    });
    return { accepted: true as const };
  },
});
