/** Lets the agent refund an order; every call waits for a person's approval. */
import { defineTool } from "relkit/tools";

export const refund = defineTool({
  id: "refund",
  target: "orders.refund",
  description: "Refund one order by its ID.",
  sideEffect: "write",
  approval: "always",
});
