/** Sends one push to a topic, and one to a condition over two topics. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const announceOffer = defineFunction({
  input: z.object({ slug: z.string(), title: z.string() }),
  output: z.object({ ids: z.array(z.string()) }),
  dependencies: { notifications: ["orders.newOffer"] },
  handler: async (input, context) => {
    // #region send
    const { newOffer } = context.notifications.orders;
    const news = await newOffer.send({ to: { provider: { topic: "news" } }, input });
    const arabicNews = await newOffer.send({
      to: { provider: { condition: "'news' in topics && 'ar' in topics" } },
      input,
    });
    // #endregion send
    return { ids: [news.id, arabicNews.id] };
  },
});
