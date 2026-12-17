/** Exports moyasar with dev values for the props and one hook. */
import { exportService } from "relkit/services";
import { findRefund } from "./hooks/find-refund.hook.js";
import { getCustomer } from "./hooks/get-customer.hook.js";
import { receiptNote } from "./hooks/receipt-note.hook.js";
import { props } from "./props.js";
import { moyasar } from "./service.js";

export default exportService(moyasar, {
  description: "Takes card payments.",
  props,
  hooks: { getCustomer, receiptNote, findRefund },
  dev: {
    props: { sandbox: true },
    hooks: { getCustomer: async ({ orderId }) => ({ email: `${orderId}@example.com` }) },
  },
});
