/** Notification descriptors with no generated registry: entry names are free strings here. */
import { defineNotification, type NotificationDescriptorAny } from "relkit/notifications";
import { z } from "zod";

const input = z.object({ orderId: z.string(), carrier: z.string().default("DHL") });

const smallest = defineNotification({ input, content: () => ({ title: "Shipped" }) });
const notBroadcast: false = smallest.broadcast;
void notBroadcast;

const orderShipped = defineNotification({
  id: "orderShipped",
  title: "Order updates",
  input,
  content: ({ orderId, carrier }, { locale, channel }) => ({
    title: locale === "ar" ? "طلبك في الطريق" : "Your order is on its way",
    body: channel === "push" ? carrier.toUpperCase() : `Order ${orderId}`,
    url: `/orders/${orderId}`,
    data: { orderId },
  }),
  channels: {
    push: {
      // No registry declares entries here, so any name is accepted.
      connection: "anything",
      after: "2 minutes",
      unless: "seen",
      ttl: "3 hours",
      collapseKey: ({ orderId }) => orderId,
      provider: { android: { notification: { channel_id: "orders" } } },
    },
  },
  preference: "optIn",
  urgency: "active",
  sensitiveFields: ["orderId"],
  examples: { dhl: { orderId: "ord_1042" } },
});
const id: "orderShipped" = orderShipped.id;
const profile: "anything" | undefined = orderShipped.channels.push?.profile;
const anyNotification: NotificationDescriptorAny = orderShipped;
void [id, profile, anyNotification];

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  channels: { inbox: false, push: { provider: ({ orderId }) => ({ thread_id: orderId }) } },
});

const broadcast: true = defineNotification({
  input,
  content: () => ({ title: "New post" }),
  broadcast: true,
}).broadcast;
void broadcast;

defineNotification({
  input,
  // @ts-expect-error the text reads a field the input lacks
  content: ({ eta }) => ({ title: `Arrives ${eta}` }),
});

// @ts-expect-error a text needs a title
defineNotification({ input, content: () => ({ body: "On its way" }) });

// @ts-expect-error the text is written at once, not later
defineNotification({ input, content: async () => ({ title: "Shipped" }) });

// @ts-expect-error a value for the client is a string
defineNotification({ input, content: () => ({ title: "Shipped", data: { count: 1 } }) });

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error a channel that does not exist
  channels: { sms: true },
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error the inbox is on or off
  channels: { inbox: { live: true } },
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error a push waits for "seen" or "read"
  channels: { push: { unless: "archived" } },
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error a wait is a duration such as "2 minutes"
  channels: { push: { after: "soon" } },
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error the provider's fields read a field the input lacks
  channels: { push: { provider: ({ eta }) => ({ thread_id: eta }) } },
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error the provider's fields are a record
  channels: { push: { provider: () => "thread" } },
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error a preference is "required", "optIn" or left out
  preference: "optional",
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error a broadcast is declared with true or false
  broadcast: "everyone",
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error an unknown option is an error on its key
  category: "orders",
});

defineNotification({
  input,
  content: () => ({ title: "Shipped" }),
  // @ts-expect-error an example omits a required field of the input
  examples: { dhl: { carrier: "DHL" } },
});
