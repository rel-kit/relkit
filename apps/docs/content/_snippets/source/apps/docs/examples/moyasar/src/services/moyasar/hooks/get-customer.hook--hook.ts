import { exportService } from "relkit/services";
import { z } from "zod";

export const getCustomer = exportService.hook({
  description: "Returns the customer to charge for an order.",
  input: z.object({ orderId: z.string() }),
  output: z.object({ email: z.string() }),
});
