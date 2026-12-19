/** A hook with no default and no dev implementation: calling it fails in development. */
import { exportService } from "relkit/services";
import { s } from "relkit/schema";

export const findRefund = exportService.hook({
  description: "Returns the refund reason for an order.",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
});
