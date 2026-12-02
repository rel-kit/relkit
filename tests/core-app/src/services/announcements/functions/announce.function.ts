/** Publishes one announcement to the feed. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import feed from "../channels/feed.channel.js";

export default defineFunction({
  id: "announcements.announce",
  input: z.object({ message: z.string() }),
  output: z.object({ accepted: z.literal(true) }),
  dependencies: { channels: { feed } },
  handler: async ({ message }, context) => {
    await context.channels.feed.trigger({}, "posted", { message });
    return { accepted: true as const };
  },
});
