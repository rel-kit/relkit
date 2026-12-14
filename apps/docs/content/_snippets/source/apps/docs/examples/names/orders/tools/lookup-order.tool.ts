/** Lets an agent read one order, naming the function instead of importing it. */
import { defineTool } from "relkit/tools";

export const lookupOrder = defineTool({
  target: "orders.getOrder",
  description: "Look up an order by ID",
  sideEffect: "read",
  approval: "never",
  timeoutMs: 2_000,
});
