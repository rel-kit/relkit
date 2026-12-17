/** Descriptors of the stand-in package: one exported service with two hooks and a props schema. */
import { defineEvent } from "relkit/events";
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import { defineService, exportService } from "relkit/services";
import { getCustomer, props, receiptNote } from "./hooks.js";

export const charge = defineFunction({
  input: s.string(),
  output: s.string(),
  handler: (id, context) => `${id} ${context.props.currency}`,
});

export const moyasar = exportService(defineService({ id: "moyasar", functions: { charge } }), {
  props,
  hooks: { getCustomer, receiptNote },
});

export const paid = defineEvent({ id: "moyasar_paid", input: s.object({ orderId: s.string() }) });
