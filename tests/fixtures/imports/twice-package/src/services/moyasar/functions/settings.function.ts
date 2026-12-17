/** Reports the import's currency and the end of its secret key. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const settings = defineFunction({
  input: s.object({}),
  output: s.object({ currency: s.string(), key: s.string() }),
  handler: async (_input, context) => ({
    currency: context.props.currency,
    key: context.env.MOYASAR_SECRET_KEY.slice(-4),
  }),
});
