/** Notifications (Labs): the overview, the inbox page and the sources their examples come from. */
import type { ApiPackage } from "./documentation-catalog.js";
import { group, relation } from "./guide-catalog-helpers.js";

export const notificationsGuideGroup = group("docs/build/notifications", "Notifications", [
  "index",
  "inbox",
]);

const notifications = "apps/docs/examples/notifications";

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
] as const;
