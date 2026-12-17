/** Mounts the moyasar export of the fixture package as payments. */
// #region import
import { moyasar } from "@acme/moyasar";
import { importService } from "relkit/services";

export const payments = importService(moyasar, {
  props: { callbackUrl: "https://shop.example.com/callback" },
  hooks: {
    getCustomer: { handler: async ({ orderId }) => ({ email: `${orderId}@shop.example.com` }) },
  },
});
// #endregion import
