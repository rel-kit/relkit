/** Stands in for the parts of this package's generated `.relkit/generated/context-registry.d.ts` that the "Export a service" guide uses. */

declare global {
  namespace Relkit {
    interface ApplicationContextRegistry {
      readonly props: import("relkit/services").ExportPropsOutput<
        (typeof import("./src/services/moyasar/props.js"))["props"]
      >;
    }
    namespace Names {
      interface Functions {
        "moyasar.createPayment": (typeof import("./src/services/moyasar/functions/create-payment.function.js"))["createPayment"];
      }
      interface PublicFunctions {
        "moyasar.createPayment": (typeof import("./src/services/moyasar/functions/create-payment.function.js"))["createPayment"];
      }
      interface Hooks {
        "moyasar.getCustomer": (typeof import("./src/services/moyasar/hooks/get-customer.hook.js"))["getCustomer"];
        "moyasar.receiptNote": (typeof import("./src/services/moyasar/hooks/receipt-note.hook.js"))["receiptNote"];
      }
    }
  }
}

export {};
