/** The customer who pays for an order. */
import { exportService } from "relkit/services";
import { s } from "relkit/schema";

export const customerOf = exportService.hook({
  description: "Returns the email of the customer who pays for an order.",
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
});
