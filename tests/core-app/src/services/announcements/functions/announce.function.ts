/** Publishes one announcement to the feed. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const announce = defineFunction({
  input: z.object({ message: z.string() }),
  output: z.object({ accepted: z.literal(true) }),
  dependencies: { channels: ["announcements.feed"] },
  handler: async ({ message }, context) => {
    await context.channels.announcements.feed.trigger({}, "posted", { message });
    return { accepted: true as const };
  },
});
