import type { created } from "./events/order-created.event.js";

declare global {
  namespace Relkit {
    interface EventRegistry {
      "orders.created": typeof created;
    }
  }
}

export {};
