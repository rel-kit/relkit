import { exportService } from "relkit/services";
import { getCustomer } from "./hooks/get-customer.hook.js";
import { receiptNote } from "./hooks/receipt-note.hook.js";
import { props } from "./props.js";
import { moyasar } from "./service.js";

export default exportService(moyasar, {
  description: "Takes card payments through Moyasar.",
  props,
  hooks: { getCustomer, receiptNote },
});
