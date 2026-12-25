export const deleteAccount = defineFunction({
  input: z.object({ userId: z.string() }),
  output: z.object({}),
  dependencies: { functions: ["notifications.removeUser"] },
  handler: async ({ userId }, context) => {
    await context.functions.notifications.removeUser({ userId });
    return {};
  },
});
