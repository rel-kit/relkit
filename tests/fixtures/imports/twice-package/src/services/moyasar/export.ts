/** Exports moyasar with its entities, props, cache and job, to be imported more than once. */
import { exportService } from "relkit/services";
import { customerOf } from "./hooks/customer-of.hook.js";
import { props } from "./props.js";
import { moyasar } from "./service.js";

export default exportService(moyasar, {
  props,
  hooks: { customerOf },
  dev: {
    props: { currency: "SAR" },
    hooks: { customerOf: async ({ orderId }) => ({ email: `${orderId}@dev.example.com` }) },
  },
});
