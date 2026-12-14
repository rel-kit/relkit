/** Stands in for the `Relkit.Names` part of this guide app's generated `.relkit/generated/context-registry.d.ts`. */
declare global {
  namespace Relkit {
    namespace Names {
      interface Functions {
        "orders.health": (typeof import("./src/services/orders/functions/health.function.js"))["health"];
        "orders.startExport": (typeof import("./src/services/orders/functions/start-export.function.js"))["startExport"];
      }
      interface PublicFunctions {
        "orders.health": (typeof import("./src/services/orders/functions/health.function.js"))["health"];
        "orders.startExport": (typeof import("./src/services/orders/functions/start-export.function.js"))["startExport"];
      }
      interface Tasks {
        "orders.exportOrders": (typeof import("./src/services/orders/tasks/export-orders.task.js"))["exportOrders"];
      }
      // The job the task's `job` option makes.
      interface Jobs {
        "orders.exportOrders": (typeof import("./src/services/orders/tasks/export-orders.task.js"))["exportOrders"];
      }
    }
  }
}

export {};
