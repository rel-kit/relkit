import { defineTool } from "relkit";

export const lookupOrder = defineTool({
  target: "orders.get",
  description: "Read one order",
  sideEffect: "read",
  approval: "never",
});
