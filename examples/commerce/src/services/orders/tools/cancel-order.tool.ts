/** Exposes the order deletion function as a write tool requiring explicit approval before invocation. */
import { defineTool } from "relkit/tools";

export const cancelOrder = defineTool({
  id: "orders.cancel-order",
  target: "orders.deleteOrder",
  description: "Cancel one order after a human approves the write",
  sideEffect: "write",
  approval: "always",
  timeoutMs: 2_000,
});
