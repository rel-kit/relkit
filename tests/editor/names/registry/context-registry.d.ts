/** The `Relkit.Names` part of the fixture's generated `context-registry.d.ts`, in the generator's form. */
declare global {
  namespace Relkit {
    namespace Names {
      interface Agents {
        readonly "orders.support": (typeof import("../src/services/orders/support.agent.js"))["support"];
      }
      interface Errors {
        readonly "orders.notFound": (typeof import("../src/services/orders/not-found.error.js"))["notFound"];
      }
      interface Functions {
        readonly "orders.createOrder": (typeof import("../src/services/orders/create-order.function.js"))["createOrder"];
        readonly "orders.getOrder": (typeof import("../src/services/orders/get-order.function.js"))["getOrder"];
        readonly "orders.reorder": (typeof import("../src/services/orders/reorder.function.js"))["reorder"];
      }
      interface Jobs {
        readonly "orders.exportOrders": (typeof import("../src/services/orders/export-orders.job.js"))["exportOrders"];
      }
      interface PublicFunctions {
        readonly "orders.createOrder": (typeof import("../src/services/orders/create-order.function.js"))["createOrder"];
        readonly "orders.getOrder": (typeof import("../src/services/orders/get-order.function.js"))["getOrder"];
        readonly "orders.reorder": (typeof import("../src/services/orders/reorder.function.js"))["reorder"];
      }
      interface Services {
        readonly orders: (typeof import("../src/services/orders/service.js"))["orders"];
      }
      interface Tasks {
        readonly "orders.exportOrders": (typeof import("../src/services/orders/export-orders.task.js"))["exportOrders"];
      }
      interface Tools {
        readonly "orders.lookupOrder": (typeof import("../src/services/orders/lookup-order.tool.js"))["lookupOrder"];
      }
      interface Listed {
        orders: {
          readonly functions: "orders.createOrder" | "orders.getOrder" | "orders.reorder";
          readonly tasks: "orders.exportOrders";
          readonly jobs: "orders.exportOrders";
        };
      }
    }
  }
}

export {};
