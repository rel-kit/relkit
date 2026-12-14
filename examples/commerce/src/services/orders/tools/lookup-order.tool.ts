/** Exposes the checked order lookup as a read-only tool requiring no approval and retaining its two-second timeout. */
import { defineTool } from "relkit/tools";

export const lookupOrder = defineTool({
  id: "orders.lookup-order",
  // The tool takes the named function's checked input and output schemas.
  target: "orders.getOrder",
  description: "Read one order by ID",
  // Models may call this read-only tool without a human approval step.
  sideEffect: "read",
  approval: "never",
  timeoutMs: 2_000,
});
