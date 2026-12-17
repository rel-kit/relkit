/** The customer to charge; the importer must write it. */
import { s } from "relkit/schema";
import { exportService } from "relkit/services";

export const getCustomer = exportService.hook({
  description: "Returns the customer to charge for an order.",
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
});
