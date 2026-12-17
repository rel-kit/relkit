/** Charges an order through the package's own names. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const charge = defineFunction({
  input: s.object({ orderId: s.string(), amount: s.number(), locale: s.string().default("en") }),
  output: s.object({
    email: s.string(),
    amount: s.string(),
    reference: s.string(),
    line: s.string(),
    key: s.string(),
  }),
  dependencies: {
    cache: ["moyasar.idempotency"],
    functions: ["moyasar.lookup"],
    hooks: ["moyasar.getCustomer", "moyasar.describe"],
  },
  errors: ["moyasar.declined"],
  handler: async ({ orderId, amount, locale }, context) => {
    if (amount <= 0) context.fail("moyasar.declined", { reason: "amount" });
    await context.cache.moyasar.idempotency.set(orderId, `pay_${orderId}`);
    const { reference } = await context.functions.moyasar.lookup({ orderId });
    const customer = await context.hooks.moyasar.getCustomer({ orderId });
    const line = await context.hooks.moyasar.describe({ orderId, locale });
    const key = context.env.MOYASAR_SECRET_KEY.slice(-4);
    return {
      email: customer.email,
      amount: `${amount} ${context.props.currency}`,
      reference,
      line,
      key,
    };
  },
});
