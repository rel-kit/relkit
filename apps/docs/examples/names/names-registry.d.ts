/** Stands in for the `Relkit.Names` part of the generated `.relkit/generated/context-registry.d.ts`. */
import type { NotificationsExport } from "relkit/notifications";
import type { PushEntriesOf } from "relkit/notifications/provider";
import type { ImportedMemberOf } from "relkit/services";

type NotificationsFunction<Word extends string> = ImportedMemberOf<
  NotificationsExport,
  `function:${Word}`
>;
/** The entries of the push page's configuration, which type `provider` and `to` of a broadcast. */
type DocsPushEntries = PushEntriesOf<(typeof import("../notifications/push.config.js"))["default"]>;

declare global {
  namespace Relkit {
    interface PushEntries extends DocsPushEntries {}
    namespace Names {
      interface Functions {
        "orders.createOrder": (typeof import("./orders/functions/create-order.function.js"))["createOrder"];
        "orders.getOrder": (typeof import("./orders/functions/get-order.function.js"))["getOrder"];
        "orders.cancelOrder": (typeof import("./orders/functions/cancel-order.function.js"))["cancelOrder"];
        "orders.getPrice": (typeof import("./orders/functions/get-price.function.js"))["getPrice"];
        "orders.authorizeOrder": (typeof import("./orders/functions/authorize-order.function.js"))["authorizeOrder"];
        "billing.charge": (typeof import("./billing/functions/charge.function.js"))["charge"];
        "billing.refund": (typeof import("./billing/functions/refund.function.js"))["refund"];
        // The upgrade guide's example after `relkit migrate`.
        "orders.priceOrder": (typeof import("../migrate-0-9/src/services/orders/functions/price-order.function.js"))["priceOrder"];
        "orders.placeOrder": (typeof import("../migrate-0-9/src/services/orders/functions/place-order.function.js"))["placeOrder"];
        // The agents page's greeting function, which its tool names.
        "hello.greet": (typeof import("../agents/hello.function.js"))["greet"];
        // The AI SDK page's refund function, which its tool names.
        "orders.refund": (typeof import("../agents/ai-sdk/refund-order.function.js"))["refund"];
        // The functions of the notifications service that only a handler calls.
        "notifications.addToGroup": NotificationsFunction<"addToGroup">;
        "notifications.removeFromGroup": NotificationsFunction<"removeFromGroup">;
        "notifications.removeUser": NotificationsFunction<"removeUser">;
      }
      // The functions a service exposes, which route maps can target.
      interface PublicFunctions {
        "orders.createOrder": (typeof import("./orders/functions/create-order.function.js"))["createOrder"];
        "orders.getOrder": (typeof import("./orders/functions/get-order.function.js"))["getOrder"];
        "orders.cancelOrder": (typeof import("./orders/functions/cancel-order.function.js"))["cancelOrder"];
        "orders.getPrice": (typeof import("./orders/functions/get-price.function.js"))["getPrice"];
        "orders.authorizeOrder": (typeof import("./orders/functions/authorize-order.function.js"))["authorizeOrder"];
        "billing.charge": (typeof import("./billing/functions/charge.function.js"))["charge"];
        "billing.refund": (typeof import("./billing/functions/refund.function.js"))["refund"];
        // The upgrade guide's example after `relkit migrate`.
        "orders.priceOrder": (typeof import("../migrate-0-9/src/services/orders/functions/price-order.function.js"))["priceOrder"];
        "orders.placeOrder": (typeof import("../migrate-0-9/src/services/orders/functions/place-order.function.js"))["placeOrder"];
        // The notifications pages' functions, which the service RelKit ships holds.
        "notifications.listInbox": NotificationsFunction<"listInbox">;
        "notifications.getPreferences": NotificationsFunction<"getPreferences">;
        "notifications.setPreference": NotificationsFunction<"setPreference">;
        "notifications.getSummary": NotificationsFunction<"getSummary">;
        "notifications.markSeen": NotificationsFunction<"markSeen">;
        "notifications.markRead": NotificationsFunction<"markRead">;
        "notifications.archive": NotificationsFunction<"archive">;
        "notifications.registerDevice": NotificationsFunction<"registerDevice">;
        "notifications.unregisterDevice": NotificationsFunction<"unregisterDevice">;
        "notifications.getPushIdentity": NotificationsFunction<"getPushIdentity">;
      }
      interface Events {
        "orders.orderCreated": (typeof import("./orders/events/order-created.event.js"))["orderCreated"];
        "orders.placed": (typeof import("../migrate-0-9/src/services/orders/events/order-placed.event.js"))["placed"];
        // The events pages' event, which keeps the one-word id `created`.
        "orders.created": (typeof import("../events/order-created.event.js"))["created"];
        // The notifications page's event.
        "orders.orderLeft": (typeof import("../notifications/order-left.event.js"))["orderLeft"];
      }
      interface Channels {
        "orders.updates": (typeof import("../migrate-0-9/src/services/orders/channels/order-updates.channel.js"))["updates"];
      }
      interface Caches {
        "orders.prices": (typeof import("./orders/cache/prices.cache.js"))["prices"];
        "orders.rateLimits": (typeof import("./orders/cache/rate-limits.cache.js"))["rateLimits"];
      }
      interface Tasks {
        "orders.exportOrders": (typeof import("./orders/tasks/export-orders.task.js"))["exportOrders"];
        "receipts.send": (typeof import("../jobs/send-receipt.job.js"))["send"];
        "orders.charge": (typeof import("../jobs/charge-order.job.js"))["charge"];
      }
      // The job-testing page's job, which its function triggers, and the retry page's job.
      interface Jobs {
        "receipts.sendReceipt": (typeof import("../jobs/send-receipt.job.js"))["sendReceipt"];
        "orders.chargeOrder": (typeof import("../jobs/charge-order.job.js"))["chargeOrder"];
        "orders.exportOrders": (typeof import("./orders/jobs/export-orders.job.js"))["exportOrders"];
      }
      interface Tools {
        "orders.lookupOrder": (typeof import("./orders/tools/lookup-order.tool.js"))["lookupOrder"];
        "hello.lookup": (typeof import("../agents/lookup.tool.js"))["lookup"];
        "orders.refund": (typeof import("../agents/ai-sdk/refund-order.tool.js"))["refund"];
      }
      interface Errors {
        "orders.notFound": (typeof import("./orders/errors/not-found.error.js"))["notFound"];
        // The error the events pages retry.
        "orders.mailUnavailable": (typeof import("../events/mail-unavailable.error.js"))["mailUnavailable"];
      }
      // The emails and PDFs pages' descriptors.
      interface Emails {
        "orders.receipt": (typeof import("../emails/order-receipt.email.js"))["orderReceipt"];
        "accounts.welcome": (typeof import("../emails/welcome.email.js"))["welcome"];
      }
      interface Notifications {
        "orders.orderShipped": (typeof import("../notifications/order-shipped.notification.js"))["orderShipped"];
        "orders.orderArriving": (typeof import("../notifications/order-arriving.notification.js"))["orderArriving"];
        "orders.roadClosed": (typeof import("../notifications/road-closed.notification.js"))["roadClosed"];
      }
      interface Pdfs {
        "orders.invoice": (typeof import("../pdfs/invoice.pdf.js"))["invoice"];
      }
      interface Buckets {
        "orders.receipts": (typeof import("../pdfs/receipts.bucket.js"))["receipts"];
      }
      interface Constants {
        "orders.limits": (typeof import("./orders/constants/limits.constants.js"))["limits"];
      }
    }
  }
}

export {};
