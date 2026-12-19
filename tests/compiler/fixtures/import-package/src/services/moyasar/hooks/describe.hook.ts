/** The line a receipt shows; the importer may write it. */
import { s } from "relkit/schema";
import { exportService } from "relkit/services";

export const describe = exportService.hook({
  description: "Returns the receipt line of a payment.",
  input: s.object({ orderId: s.string(), locale: s.string() }),
  output: s.string(),
  default: ({ orderId }) => `Payment for ${orderId}`,
});
