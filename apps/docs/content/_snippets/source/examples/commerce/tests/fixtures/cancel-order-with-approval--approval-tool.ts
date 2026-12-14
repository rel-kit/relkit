import { defineTool } from "relkit/tools";

export const cancelOrder = defineTool({
  id: "orders.cancel-order-on-write",
  target: "orders.deleteOrder",
  description: "Cancel an order after confirmation",

  sideEffect: "write",
  approval: "on-write",
  timeoutMs: 2_000,
  mcp: false,
});
