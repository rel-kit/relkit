/** Mounts the moyasar export of the fixture package as payments. */
// #region import
import { moyasar } from "@acme/moyasar";
import { importService } from "relkit/services";

export const payments = importService(moyasar, {
  props: { callbackUrl: "https://shop.example.com/callback" },
  hooks: {
    // Runs with the application's clients for what it declares.
    getCustomer: {
      dependencies: { functions: ["shop.customerOf"] },
      handler: async ({ orderId }, relkit) => relkit.functions.shop.customerOf({ orderId }),
    },
    // Writes Arabic lines itself and hands every other locale back to the package's default.
    describe: {
      handler: async (input, _relkit, next) =>
        input.locale === "ar" ? `دفعة ${input.orderId}` : next(input),
    },
  },
  access: { refund: { roles: ["admin"] } },
});
// #endregion import
