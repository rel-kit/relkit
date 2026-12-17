/** Mounts moyasar a second time, as payments-eu, with its own currency and hook. */
// #region import
import { moyasar } from "@acme/moyasar";
import { importService } from "relkit/services";

export const paymentsEu = importService(moyasar, {
  props: { currency: "EUR" },
  hooks: {
    customerOf: { handler: async ({ orderId }) => ({ email: `${orderId}@eu.example.com` }) },
  },
});
// #endregion import
