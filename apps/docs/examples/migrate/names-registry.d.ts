/** Stands in for the `Relkit.Names` part of this guide app's generated `.relkit/generated/context-registry.d.ts`. */
declare global {
  namespace Relkit {
    namespace Names {
      interface Functions {
        "orders.createOrder": (typeof import("./src/services/orders/functions/create-order.function.js"))["createOrder"];
        "orders.getOrder": (typeof import("./src/services/orders/functions/get-order.function.js"))["getOrder"];
      }
      interface PublicFunctions {
        "orders.createOrder": (typeof import("./src/services/orders/functions/create-order.function.js"))["createOrder"];
        "orders.getOrder": (typeof import("./src/services/orders/functions/get-order.function.js"))["getOrder"];
      }
      interface Errors {
        "orders.notFound": (typeof import("./src/services/orders/errors/order-not-found.error.js"))["notFound"];
      }
    }
  }
}

export {};
