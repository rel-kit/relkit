/** Stands in for the `Relkit.Names` and handle parts of a generated `context-registry.d.ts`. */
type Descriptors = typeof import("./descriptors.js");

declare global {
  namespace Relkit {
    interface EventRegistry {
      readonly "orders.placed": Descriptors["orderPlaced"];
    }
    interface HandleServices {
      orders: typeof import("./service-lists.js").orders;
      shop: typeof import("./map-service.js").shop;
    }
    /** The handle's earlier keys by stored ID, as `relkit check` writes them. */
    interface HandleCaches {
      /** @deprecated Read it by service and name: relkit.cache.orders.prices. */
      readonly "orders.prices": Descriptors["prices"];
    }
    interface HandleAgents {
      /** @deprecated Read it by service and name: relkit.agents.orders.orderSupport. */
      readonly "orders.order-support": Descriptors["orderSupport"];
    }
    namespace Names {
      interface Agents {
        "orders.orderSupport": Descriptors["orderSupport"];
      }
      interface Functions {
        "orders.createOrder": Descriptors["createOrder"];
        "orders.getOrder": Descriptors["getOrder"];
        "billing.charge": Descriptors["charge"];
        "orders.recalculate": Descriptors["recalculate"];
        "orders.quote": Descriptors["quote"];
      }
      /** Every function but `orders.recalculate`, which `orders` does not list. */
      interface PublicFunctions {
        "orders.createOrder": Descriptors["createOrder"];
        "orders.getOrder": Descriptors["getOrder"];
        "billing.charge": Descriptors["charge"];
        "orders.quote": Descriptors["quote"];
      }
      interface Services {
        orders: typeof import("./service-lists.js").orders;
        shop: typeof import("./map-service.js").shop;
      }
      interface Listed {
        orders: {
          readonly functions: "orders.createOrder" | "orders.getOrder";
          readonly tasks: "orders.exportOrders";
          readonly jobs: "orders.exportOrders";
        };
      }
      interface Middleware {
        "orders.tenant": typeof import("./owned-middleware-descriptors.js").tenant;
        "orders.audit": typeof import("./owned-middleware-descriptors.js").audit;
        /** A mount has no dot in its name, so `defineMiddleware(path, name)` never takes it. */
        analytics: typeof import("./owned-middleware.js").mounted;
      }
      interface Notifications {
        "orders.orderShipped": Descriptors["orderShipped"];
      }
      interface Tasks {
        "orders.exportOrders": Descriptors["exportOrders"];
      }
      interface Caches {
        "orders.prices": Descriptors["prices"];
        "orders.rateLimits": Descriptors["rateLimits"];
        "orders.labels": Descriptors["labels"];
      }
      interface Tools {
        "orders.lookupOrder": Descriptors["lookupOrder"];
      }
      interface Errors {
        "orders.notFound": Descriptors["orderNotFound"];
      }
      interface Transforms {
        "text.toUpper": Descriptors["toUpper"];
      }
      interface Channels {
        "orders.orderUpdates": Descriptors["orderUpdates"];
      }
      interface Events {
        "orders.orderPlaced": Descriptors["orderPlaced"];
      }
      interface Constants {
        "orders.limits": Descriptors["limits"];
      }
      interface Prompts {
        "orders.greeting": Descriptors["greeting"];
      }
      interface Databases {
        database: unknown;
        analytics: unknown;
      }
      interface Jobs {
        "orders.exportOrders": Descriptors["exportOrdersJob"];
      }
    }
  }
}

export {};
