/** Exports moyasar for the import tests. */
import { exportService } from "relkit/services";
import { describe } from "./hooks/describe.hook.js";
import { getCustomer } from "./hooks/get-customer.hook.js";
import { props } from "./props.js";
import { moyasar } from "./service.js";

export default exportService(moyasar, {
  description: "Takes card payments.",
  props,
  hooks: { getCustomer, describe },
  dev: {
    props: { callbackUrl: "https://dev.example.com/callback" },
    hooks: { getCustomer: async ({ orderId }) => ({ email: `${orderId}@dev.example.com` }) },
  },
});
