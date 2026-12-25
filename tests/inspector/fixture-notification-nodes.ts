/** The notifications of the commerce Inspector fixture, as the graph and as their authority have them. */
import type { InspectorNotification } from "../../packages/relkit/src/inspector-api/index.ts";

const source = (name: string) => ({
  file: `src/services/orders/notifications/${name}.notification.ts`,
  line: 3,
  column: 1,
});

const LONG_TITLE =
  "Your order of a hand-woven Upper Egyptian kilim, three brass lanterns and one very long product name is on its way";

export const notificationNodes = [
  {
    kind: "notification",
    id: "orders.orderShipped",
    domainId: "orders",
    source: source("order-shipped"),
    input: {
      type: "object",
      required: ["orderId", "body"],
      properties: {
        orderId: { type: "string" },
        carrier: { type: "string", enum: ["DHL", "Aramex"] },
        body: { type: "string", description: "The text under the title." },
        title: { type: "string" },
        note: { anyOf: [{ type: "string" }, { type: "null" }] },
        pickup: {
          anyOf: [
            { type: "string" },
            { type: "object", properties: { gate: { type: "number" } } },
            { type: "null" },
          ],
        },
      },
    },
    examples: [
      {
        name: "dhl",
        input: {
          orderId: "ord_100",
          carrier: "DHL",
          body: "DHL brings it today.",
          note: null,
          pickup: { gate: 4 },
        },
      },
      {
        name: "long",
        input: {
          orderId: "ord_200",
          title: LONG_TITLE,
          body: "It left the warehouse in Alexandria this morning. ".repeat(12).trim(),
        },
      },
    ],
    channels: ["inbox", "push"],
    urgency: "active",
    broadcast: false,
    sensitiveFields: ["body"],
  },
  {
    kind: "notification",
    id: "orders.newCollection",
    domainId: "orders",
    source: source("new-collection"),
    input: { type: "object", required: ["title"], properties: { title: { type: "string" } } },
    examples: [{ name: "spring", input: { title: "The spring collection is here" } }],
    channels: ["push"],
    urgency: "passive",
    broadcast: true,
  },
  {
    kind: "notification",
    id: "orders.refunded",
    domainId: "orders",
    source: source("refunded"),
    input: { type: "object", required: ["orderId"], properties: { orderId: { type: "string" } } },
    channels: ["inbox"],
    preference: "required",
    urgency: "active",
    broadcast: false,
  },
] as const;

const shared = { sensitiveFields: [], locales: ["en", "ar"], defaultLocale: "en" } as const;
const entry = { destination: "outbox", entry: "default", adapter: "fcm", ttl: "1 day" } as const;

/** What the notifications authority knows of each, by its ID. */
export const details: Readonly<Record<string, InspectorNotification>> = {
  "orders.orderShipped": {
    ...shared,
    id: "orders.orderShipped",
    broadcast: false,
    channels: ["inbox", "push"],
    preference: "optOut",
    urgency: "active",
    sensitiveFields: ["body"],
    push: { ...entry, after: "2 minutes", unless: "seen" },
  },
  "orders.newCollection": {
    ...shared,
    id: "orders.newCollection",
    broadcast: true,
    channels: ["push"],
    preference: "optOut",
    urgency: "passive",
    push: { ...entry, after: null, unless: null },
  },
  "orders.refunded": {
    ...shared,
    id: "orders.refunded",
    broadcast: false,
    channels: ["inbox"],
    preference: "required",
    urgency: "active",
    push: null,
  },
};
