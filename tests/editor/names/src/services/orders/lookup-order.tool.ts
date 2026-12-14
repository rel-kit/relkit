/** A tool on the function that reads an order, named by that function's name. */
import { defineTool } from "relkit/tools";

export const lookupOrder = defineTool({
  target: "orders.getOrder",
  description: "Read an order",
  sideEffect: "read",
  approval: "never",
});
