/** Lets the agent refund an order; every call waits for a person's approval. */
import { defineTool } from "relkit/tools";
import refundOrder from "./refund-order.function.js";

export default defineTool({
  id: "orders.refund",
  target: refundOrder,
  description: "Refund one order by its ID.",
  sideEffect: "write",
  approval: "always",
});
