/** A hook the importing application must write: who pays for an order. */
import { exportService } from "relkit/services";
import { z } from "zod";

export const getCustomer = exportService.hook({
  description: "Returns the customer who pays for an order.",
  input: z.object({ orderId: z.string() }),
  output: z.object({ name: z.string(), email: z.string() }),
});
