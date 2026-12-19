/** Exports the moyasar service for other RelKit applications to import. */
import { exportService } from "relkit/services";
import { getCustomer } from "./hooks/get-customer.hook.js";
import { props } from "./props.js";
import { moyasar } from "./service.js";

export default exportService(moyasar, {
  description: "Takes card payments through Moyasar.",
  props,
  hooks: { getCustomer },
  dev: {
    props: { callbackUrl: "http://localhost:3000/moyasar/return" },
    hooks: {
      getCustomer: async ({ orderId }) => ({ name: "Dev", email: `${orderId}@example.com` }),
    },
  },
});
