/** Declares one public channel partition per order, carrying its status changes. */
import { defineChannel } from "relkit/realtime";
import { z } from "zod";

export const status = defineChannel({
  id: "status",
  params: z.object({ orderId: z.string().min(1) }),
  events: {
    statusChanged: z.object({
      orderId: z.string(),
      status: z.enum(["received", "packed", "shipped"]),
    }),
  },
  client: { public: true },
  replay: { retentionMs: 300_000, maxEvents: 1_000 },
});
