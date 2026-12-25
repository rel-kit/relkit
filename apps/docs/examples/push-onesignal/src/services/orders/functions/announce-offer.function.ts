/** Sends one push to a segment, and one to the users with a tag. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const announceOffer = defineFunction({
  input: z.object({ slug: z.string(), title: z.string() }),
  output: z.object({ ids: z.array(z.string()) }),
  dependencies: { notifications: ["orders.newOffer"] },
  handler: async (input, context) => {
    // #region send
    const { newOffer } = context.notifications.orders;
    const active = await newOffer.send({
      to: { provider: { included_segments: ["Active Subscriptions"] } },
      input,
    });
    const pro = await newOffer.send({
      to: { provider: { filters: [{ field: "tag", key: "plan", relation: "=", value: "pro" }] } },
      input,
    });
    // #endregion send
    return { ids: [active.id, pro.id] };
  },
});
