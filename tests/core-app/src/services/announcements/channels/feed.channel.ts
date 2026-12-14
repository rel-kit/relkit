/** Public feed with a short replay window. */
import { defineChannel } from "relkit/realtime";
import { z } from "zod";

export const feed = defineChannel({
  params: z.object({}),
  events: { posted: z.object({ message: z.string() }) },
  client: { public: true },
  replay: { retentionMs: 300_000, maxEvents: 100 },
});
