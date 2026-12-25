/** Notifications (Labs): the overview, a page per task and the sources their examples come from. */
import type { ApiPackage } from "./documentation-catalog.js";
import { group, relation } from "./guide-catalog-helpers.js";

export const notificationsGuideGroup = group("docs/build/notifications", "Notifications", [
  "index",
  "inbox",
  "push",
  "browser",
  "broadcasts",
  "delivery",
  "testing",
]);

const notifications = "apps/docs/examples/notifications";
const browser = "apps/docs/examples/notifications-browser/src";

export const notificationsGuideRelations = [
  relation(
    "docs/build/notifications/index",
    ["notifications", "functions", "events"] satisfies readonly ApiPackage[],
    [
      `${notifications}/order-shipped.notification.ts`,
      `${notifications}/service.ts`,
      `${notifications}/ship-order.function.ts`,
      `${notifications}/tell-buyer-and-seller.function.ts`,
    ],
  ),
  relation(
    "docs/build/notifications/inbox",
    ["notifications", "routes"] satisfies readonly ApiPackage[],
    [
      `${notifications}/routes/inbox.route.ts`,
      `${notifications}/routes/preferences.route.ts`,
      `${notifications}/routes/read.route.ts`,
    ],
  ),
  relation(
    "docs/build/notifications/push",
    ["notifications", "provider", "routes"] satisfies readonly ApiPackage[],
    [
      `${notifications}/push.config.ts`,
      `${notifications}/order-arriving.notification.ts`,
      `${notifications}/routes/devices.route.ts`,
      `${notifications}/routes/device.route.ts`,
      `${notifications}/relkit-acme-push/src/index.ts`,
      `${notifications}/relkit-acme-push/src/runtime.ts`,
    ],
  ),
  relation(
    "docs/build/notifications/browser",
    ["client", "notifications"] satisfies readonly ApiPackage[],
    [
      `${browser}/inbox.tsx`,
      `${browser}/preferences.tsx`,
      `${browser}/push.ts`,
      `${browser}/app.tsx`,
      `${browser}/push-switch.tsx`,
      `${notifications}/routes/summary.route.ts`,
    ],
  ),
  relation(
    "docs/build/notifications/broadcasts",
    ["notifications", "functions"] satisfies readonly ApiPackage[],
    [
      `${notifications}/road-closed.notification.ts`,
      `${notifications}/close-road.function.ts`,
      `${notifications}/move-driver.function.ts`,
      `${notifications}/languages.service.ts`,
      `${notifications}/routes/push-identity.route.ts`,
    ],
  ),
  relation(
    "docs/build/notifications/delivery",
    ["notifications", "functions"] satisfies readonly ApiPackage[],
    [`${notifications}/cancel-arrival.function.ts`, `${notifications}/delete-account.function.ts`],
  ),
  relation(
    "docs/build/notifications/testing",
    ["testing", "notifications"] satisfies readonly ApiPackage[],
    [`${notifications}/arrival.test.ts`, `${notifications}/announce-arrival.function.ts`],
  ),
] as const;
