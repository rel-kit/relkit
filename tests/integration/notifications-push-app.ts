/** An application that writes its notifications in English and Arabic, for the tests of stored pushes. */
import { routes } from "./notifications-server-app.ts";

/** A notification that writes its text in two languages, and one that is too large on request. */
const notification = (name: string, push: string, rest = "") => `
import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

const PLACED = { en: "Order placed", ar: "تم الطلب" } as const;

export const ${name} = defineNotification({
  input: s.object({ placed: s.string().transform((day) => new Date(day)), large: s.string().default("none") }),
  content: ({ placed, large }, { channel, locale }) => ({
    title: PLACED[locale as keyof typeof PLACED],
    // The input reaches a text that is written for a device as it reaches the first one.
    body: channel + " " + (large === channel || large === locale ? "x".repeat(5_000) : placed.getUTCFullYear()),
    url: "/orders/1",
  }),
  channels: { ${push} },
  ${rest}
});
`;

/**
 * The files of the application whose pushes `notifications-push.test.ts` reads: a notification that
 * goes to devices, one that goes to users, one without push, and a function that sends any of them.
 */
export const PUSH_FILES = {
  "src/services/alerts/service.ts": `import { defineNotificationsService } from "relkit/notifications";

export const alerts = defineNotificationsService({
  inbox: { live: false },
  locales: ["en", "ar"],
});
`,
  "src/services/orders/notifications/placed.notification.ts": notification(
    "placed",
    `push: {
    after: "2 minutes",
    ttl: "1 hour",
    collapseKey: ({ placed }) => "order-" + placed.getUTCFullYear(),
    provider: ({ large }) => (large === "owned" ? { token: "taken" } : { sound: "default" }) as never,
  }`,
  ),
  "src/services/orders/notifications/herald.notification.ts": notification(
    "herald",
    'push: { connection: "users" }',
  ),
  "src/services/orders/notifications/arrived.notification.ts": notification(
    "arrived",
    "push: true",
  ),
  "src/services/orders/notifications/quiet.notification.ts": notification("quiet", "inbox: true"),
  "src/services/orders/functions/place.function.ts": `
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const place = defineFunction({
  input: s.object({
    name: s.union([s.literal("placed"), s.literal("herald"), s.literal("arrived"), s.literal("quiet")]).default("placed"),
    to: s.array(s.string()),
    locale: s.string().optional(),
    idempotencyKey: s.string().optional(),
    large: s.string().default("none"),
    fail: s.boolean().default(false),
  }),
  output: s.array(s.unknown()),
  dependencies: { notifications: ["orders"] },
  handler: async ({ name, to, large, fail, locale, idempotencyKey }, context) => {
    const receipts = await context.notifications.orders[name]
      .send({
        to,
        input: { placed: "2026-12-24", large },
        ...(locale === undefined ? {} : { locale }),
        ...(idempotencyKey === undefined ? {} : { idempotencyKey }),
      })
      // The transaction goes on, so what the send left behind would be kept.
      .catch((error: { code?: string }) => [{ refused: error.code }]);
    if (fail) throw new Error("The label printer is offline.");
    return [...receipts];
  },
});
`,
  "src/routes/place/route.ts": routes('POST: "orders.place"'),
  "src/routes/devices/route.ts": routes('POST: "alerts.registerDevice"'),
};
