/** Reports the import's settings; it reads no store, so a server serves it without Redis. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const status = defineFunction({
  input: s.object({}),
  output: s.object({ currency: s.string(), key: s.string() }),
  handler: async (_input, context) => ({
    currency: context.props.currency,
    key: context.env.MOYASAR_SECRET_KEY.slice(-4),
  }),
});
