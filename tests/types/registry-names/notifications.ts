/**
 * `dependencies.notifications` against the stand-in registry (Labs): every handler that may send one
 * lists it by name or by service, a wrong name is one error on the string, and a service does not
 * list its notifications.
 */
import { defineEventFunction } from "relkit/events";
import { defineFunction } from "relkit/functions";
import { defineTask } from "relkit/jobs";
import type { NotificationReceipt } from "relkit/notifications";
import { defineMiddleware } from "relkit/routes";
import { s } from "relkit/schema";
import { defineService } from "relkit/services";

// One user gives one receipt, and a list gives one for each.
defineFunction({
  input: s.object({ userIds: s.array(s.string()) }),
  output: s.object({}),
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async ({ userIds }, context) => {
    const { orderShipped } = context.notifications.orders;
    const input = { orderId: "ord_1042" };
    const one: NotificationReceipt = await orderShipped.send({
      to: "ada",
      input,
      locale: "ar",
      idempotencyKey: "shipped:ord_1042",
    });
    const many: readonly NotificationReceipt[] = await orderShipped.send({ to: userIds, input });
    const written: readonly NotificationReceipt[] = await orderShipped.send({
      to: ["ada", "bo"],
      input,
    });
    const stored: "stored" | "off" = one.channels.inbox;
    // @ts-expect-error a list of receipts has no single ID
    void many.id;
    // @ts-expect-error the input comes from the notification's schema
    await orderShipped.send({ to: "ada", input: { order: "ord_1042" } });
    // @ts-expect-error a send names its user
    await orderShipped.send({ input });
    // @ts-expect-error a notification that is not listed is not on the context
    void context.notifications.billing;
    void [written, stored];
    return {};
  },
});

defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: {
    // @ts-expect-error a name that is not registered
    notifications: ["orders.orderShiped"],
  },
  handler: async () => ({}),
});

defineEventFunction({
  event: "orders.placed",
  dependencies: { notifications: ["orders"] },
  handler: async (_input, context) => {
    await context.notifications.orders.orderShipped.send({ to: "ada", input: { orderId: "a" } });
  },
});

defineTask({
  version: "1",
  input: s.object({}),
  output: s.object({}),
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async (_input, context) => {
    await context.notifications.orders.orderShipped.send({ to: "ada", input: { orderId: "a" } });
    return {};
  },
});

defineMiddleware("*", {
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async (_context, next, relkit) => {
    await relkit.notifications.orders.orderShipped.send({ to: "ada", input: { orderId: "a" } });
    await next();
  },
});

defineService({
  // @ts-expect-error a service does not list its notifications
  notifications: ["orders.orderShipped"],
});
