/**
 * The stand-in package's hooks and props, in modules that do not import the service: the registry
 * reads their types from here, so reading them never reads a handler's context.
 */
import { s } from "relkit/schema";
import { exportService } from "relkit/services";

export const getCustomer = exportService.hook({
  description: "Returns the customer to charge.",
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
});

export const receiptNote = exportService.hook({
  description: "Returns the note printed on a receipt.",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  default: () => "Thank you",
});

export const props = s.object({ currency: s.string().default("SAR"), sandbox: s.boolean() });
