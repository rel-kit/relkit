/** Stands in for the `Relkit.Names` part of this guide app's generated `.relkit/generated/context-registry.d.ts`. */
declare global {
  namespace Relkit {
    namespace Names {
      interface Functions {
        "orders.createOrder": (typeof import("./src/services/orders/functions/create-order.function.js"))["createOrder"];
        "orders.priceOrder": (typeof import("./src/services/orders/functions/price-order.function.js"))["priceOrder"];
        "orders.updateStatus": (typeof import("./src/services/orders/functions/update-status.function.js"))["updateStatus"];
      }
      interface PublicFunctions {
        "orders.createOrder": (typeof import("./src/services/orders/functions/create-order.function.js"))["createOrder"];
        "orders.priceOrder": (typeof import("./src/services/orders/functions/price-order.function.js"))["priceOrder"];
        "orders.updateStatus": (typeof import("./src/services/orders/functions/update-status.function.js"))["updateStatus"];
      }
      interface Channels {
        "orders.status": (typeof import("./src/services/orders/channels/order-status.channel.js"))["status"];
      }
    }
  }
}

export {};
