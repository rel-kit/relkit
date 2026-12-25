/** Tells everybody in an audience about an offer. */
import { defineNotification } from "relkit/notifications";
import { z } from "zod";

export const newOffer = defineNotification({
  broadcast: true,
  input: z.object({ slug: z.string(), title: z.string() }),
  content: ({ slug, title }) => ({ title, url: `/offers/${slug}` }),
});
