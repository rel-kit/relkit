import { defineEvent } from "relkit/events";
import { s } from "relkit/schema";

export const parcelLeft = defineEvent({ input: s.object({ orderId: s.string() }) });
