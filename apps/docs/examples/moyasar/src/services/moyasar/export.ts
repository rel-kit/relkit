/** Exports the moyasar service for use in other applications. */
// #region export
import { exportService } from "relkit/services";
import { getCustomer } from "./hooks/get-customer.hook.js";
import { receiptNote } from "./hooks/receipt-note.hook.js";
import { props } from "./props.js";
import { moyasar } from "./service.js";

export default exportService(moyasar, {
  description: "Takes card payments through Moyasar.",
  props,
  hooks: { getCustomer, receiptNote },
  // #endregion export
  // #region dev
  dev: {
    props: { sandbox: true },
    hooks: { getCustomer: async ({ orderId }) => ({ email: `${orderId}@example.com` }) },
  },
  // #endregion dev
  // #region export
});
// #endregion export
