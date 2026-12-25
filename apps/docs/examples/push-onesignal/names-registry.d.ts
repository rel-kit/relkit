/** Stands in for the `Relkit` part of the generated `.relkit/generated/context-registry.d.ts`. */
import type { PushEntriesOf } from "relkit/notifications/provider";

type AppPushEntries = PushEntriesOf<(typeof import("./relkit.config.js"))["default"]>;

declare global {
  namespace Relkit {
    interface PushEntries extends AppPushEntries {}
    namespace Names {
      interface Notifications {
        "orders.newOffer": (typeof import("./src/services/orders/notifications/new-offer.notification.js"))["newOffer"];
        "orders.orderShipped": (typeof import("./src/services/orders/notifications/order-shipped.notification.js"))["orderShipped"];
      }
    }
  }
}

export {};
