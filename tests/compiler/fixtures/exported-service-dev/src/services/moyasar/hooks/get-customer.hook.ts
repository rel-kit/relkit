/** A hook with no default, implemented under dev. */
import { exportService } from "relkit/services";
import { s } from "relkit/schema";

export const getCustomer = exportService.hook({
  description: "Returns the customer to charge for an order.",
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
});
