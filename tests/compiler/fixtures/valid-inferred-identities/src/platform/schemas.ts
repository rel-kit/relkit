import { s } from "relkit/schema";

export const emptyInput = s.object({});
export const orderInput = s.object({ orderId: s.string() });
export const orderOutput = s.object({ orderId: s.string(), ok: s.boolean() });
export const filesInput = s.object({ parts: s.array(s.string()) });
export const filesOutput = s.object({ count: s.number() });
export const authInput = s.object({ authorization: s.string() });
export const authOutput = s.object({ allowed: s.boolean() });
export const errorData = s.object({ orderId: s.string() });
