import { s } from "relkit/schema";

export const orderInput = s.object({ orderId: s.string(), sku: s.string() });
export const lookupInput = s.object({ orderId: s.string() });
export const orderOutput = s.object({ orderId: s.string(), totalCents: s.number() });
export const eventPayload = s.object({ orderId: s.string(), sku: s.string() });
export const eventEnvelope = s.object({
  eventId: s.string(),
  version: s.number(),
  payload: eventPayload,
});
export const receiptInput = s.object({ orderId: s.string() });
export const receiptOutput = s.object({ receiptId: s.string() });
export const authInput = s.object({ authorization: s.string() });
export const authOutput = s.object({ allowed: s.boolean() });
export const agentInput = s.object({ question: s.string() });
export const agentOutput = s.object({ answer: s.string() });
export const priceKey = s.object({ sku: s.string() });
export const priceValue = s.number();
