export const subscribe = defineFunction({
  input: s.object({ plan: s.string() }),
  output: s.object({ plan: s.string(), currency: s.string() }),
  dependencies: { functions: ["moyasar.status"] },
  errors: ["moyasar.declined"],
  handler: async ({ plan }, context) => {
    if (plan === "none") context.fail("moyasar.declined", { reason: "plan" });
    const { currency } = await context.functions.moyasar.status({});
    return { plan, currency };
  },
});
