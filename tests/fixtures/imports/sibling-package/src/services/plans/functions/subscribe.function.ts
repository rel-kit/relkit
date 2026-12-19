/** Subscribes to a plan through the public function and error of its sibling, by the package's names. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

// #region subscribe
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
// #endregion subscribe
