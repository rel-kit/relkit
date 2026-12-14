import { defineChannel } from "relkit/realtime";
import { s } from "relkit/schema";

export const updates = defineChannel({
  id: "updates",
  params: s.object({ orderId: s.string() }),
  events: { placed: s.object({ totalCents: s.number() }) },
  client: { public: true },
});
