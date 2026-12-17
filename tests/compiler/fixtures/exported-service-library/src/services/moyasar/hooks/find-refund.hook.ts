/** A hook with no default; the package implements it under dev. */
import { exportService } from "relkit/services";
import { s } from "relkit/schema";

export const findRefund = exportService.hook({
  description: "Returns the refund reason for an order.",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
});
