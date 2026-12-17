/** Exports moyasar with its entities. */
import { exportService } from "relkit/services";
import { customerOf } from "./hooks/customer-of.hook.js";
import { moyasar } from "./service.js";

export default exportService(moyasar, {
  hooks: { customerOf },
  dev: { hooks: { customerOf: async ({ orderId }) => ({ email: `${orderId}@dev.example.com` }) } },
});
