/** Imports moyasar from relkit-moyasar as payments. */
import { moyasar } from "relkit-moyasar";
import { importService } from "relkit/services";

export const payments = importService(moyasar, {
  cache: "requests",
  bucket: "receipts",
  database: "default",
  props: {
    callbackUrl: "http://127.0.0.1:4000/orders",
  },
  hooks: {
    getCustomer: {
      dependencies: { functions: ["orders.checkoutCustomer"] },
      handler: ({ orderId }, relkit) => relkit.functions.orders.checkoutCustomer({ orderId }),
    },
  },
});
