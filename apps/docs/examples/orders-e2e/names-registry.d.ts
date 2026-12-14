/** Stands in for the `Relkit.Names` part of this guide app's generated `.relkit/generated/context-registry.d.ts`. */
declare global {
  namespace Relkit {
    namespace Names {
      interface Functions {
        "orders.createOrder": (typeof import("./src/services/orders/functions/create-order.function.js"))["createOrder"];
      }
      interface PublicFunctions {
        "orders.createOrder": (typeof import("./src/services/orders/functions/create-order.function.js"))["createOrder"];
      }
    }
  }
}

export {};
