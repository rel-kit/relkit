/**
 * Notifications of the commerce Inspector fixture: graph nodes, the authority behind
 * `notification.preview` and `notification.send`, a local outbox, and deliveries of every kind. A
 * test picks what the application has with `/__fixture__/notifications/mode`.
 */
import type { Hono } from "../../packages/relkit/node_modules/hono";
import type {
  InspectorActionServices,
  InspectorNotificationActionService,
  InspectorNotificationText,
  InspectorOutboxPush,
} from "../../packages/relkit/src/inspector-api/index.ts";
import { deliveryRows, manyDeliveries, queuedDelivery } from "./fixture-notification-deliveries.ts";
import { details, notificationNodes } from "./fixture-notification-nodes.ts";

/**
 * What the application has: rows, no row yet, more rows than are read at first, pushes that go to a
 * provider, notifications without their service, or no notification at all.
 */
type Mode = "filled" | "empty" | "many" | "sending" | "noService" | "none";

const at = "2026-01-01T00:00:00.000Z";

export interface NotificationFixture {
  /** The graph with the notifications of the mode. */
  readonly graph: <Graph extends { readonly nodes: readonly unknown[] }>(graph: Graph) => object;
  /** The authorities with the notifications service of the mode. */
  readonly actions: (services: InspectorActionServices) => InspectorActionServices;
  readonly reset: () => void;
  /** Adds the fixture's control routes. */
  readonly install: (app: Hono) => void;
}

export function createNotificationFixture(): NotificationFixture {
  let mode: Mode = "filled";
  let outbox = outboxPushes();
  let deliveries = deliveryRows();
  let sends: { readonly idempotencyKey: string }[] = [];
  /** Pushes of test sends that still wait, which the `worker` route puts in the outbox. */
  let queued: InspectorOutboxPush[] = [];

  const service: InspectorNotificationActionService = {
    describe: (id) => {
      const found = details[id];
      if (found === undefined || found.push === null || mode !== "sending") return found;
      return { ...found, push: { ...found.push, destination: "entry" } };
    },
    preview: ({ notificationId, input, locale = "en" }) => {
      refuseShortOrder(input);
      const { broadcast, push, urgency } = details[notificationId]!;
      return {
        locale,
        inbox: broadcast ? null : textOf(input, locale),
        push:
          push === null
            ? null
            : {
                ...textOf(input, locale),
                urgency,
                collapseKey: broadcast ? null : "order-status",
                provider: broadcast ? null : { android: { priority: "HIGH" } },
              },
      };
    },
    send: ({ notificationId, input, locale, userId, idempotencyKey }) => {
      refuseShortOrder(input);
      const again = sends.findIndex((sent) => sent.idempotencyKey === idempotencyKey);
      if (again !== -1) return { id: `ntf_test_${again + 1}`, inbox: "stored", push: "queued" };
      const id = `ntf_test_${sends.length + 1}`;
      sends = [...sends, { notificationId, input, locale: locale ?? null, userId, idempotencyKey }];
      const { push } = details[notificationId]!;
      if (push === null || userId === "user_quiet") return { id, inbox: "stored", push: "off" };
      const noDevice = userId === "user_new";
      const { title, body } = textOf(input, locale ?? "en");
      const deliveryId = `dlv_test_${sends.length}`;
      queued = [...queued, outboxPush(deliveryId, { userId, title, body: body ?? "", noDevice })];
      deliveries = [queuedDelivery(deliveryId, { userId, itemId: id }), ...deliveries];
      return { id, inbox: "stored", push: noDevice ? "noDevice" : "queued" };
    },
    outbox: () => {
      if (mode === "sending")
        return {
          available: false,
          reason:
            "Pushes go to their provider here: only relkit dev without --send-push keeps them in the local outbox.",
          pushes: [],
        };
      return { available: true, pushes: mode === "empty" ? [] : outbox };
    },
    deliveries: ({ notificationId, limit }) => {
      const rows = { empty: [], many: manyDeliveries() }[mode as string] ?? deliveries;
      const asked = rows.filter(
        ({ notification }) => notificationId === undefined || notification === notificationId,
      );
      return { available: true, deliveries: asked.slice(0, limit) };
    },
  };

  return {
    graph: (graph) =>
      mode === "none" ? graph : { ...graph, nodes: [...graph.nodes, ...notificationNodes] },
    actions: (services) =>
      mode === "none" || mode === "noService" ? services : { ...services, notifications: service },
    reset: () => {
      mode = "filled";
      outbox = outboxPushes();
      deliveries = deliveryRows();
      sends = [];
      queued = [];
    },
    install: (app) => {
      app.post("/__fixture__/notifications/mode", async (context) => {
        mode = (await context.req.json<{ mode: Mode }>()).mode;
        return context.json({ mode });
      });
      app.post("/__fixture__/notifications/worker", (context) => {
        outbox = [...outbox, ...queued];
        queued = [];
        return context.json({ outbox: outbox.length });
      });
      app.get("/__fixture__/notifications/sends", (context) => context.json({ sends }));
    },
  };
}

/** Refuses an order ID the form accepts, as a rule of the application's own schema would. */
function refuseShortOrder(input: unknown): void {
  const { orderId } = input as { orderId?: string };
  if (orderId === undefined || orderId.length >= 4) return;
  throw Object.assign(new Error("Invalid input"), {
    name: "SchemaValidationError",
    issues: [{ path: ["orderId"], code: "too_small", message: "Too short" }],
  });
}

function textOf(input: unknown, locale: string): InspectorNotificationText {
  const { orderId = "", body, title } = input as Record<string, string | undefined>;
  const arabic = locale === "ar";
  return {
    title: title ?? (arabic ? `طلبك ${orderId} في الطريق` : `Order ${orderId} is on its way`),
    body: body ?? null,
    url: orderId === "" ? "/collections/new" : `/orders/${orderId}`,
    imageUrl: null,
    data: orderId === "" ? {} : { orderId },
  };
}

/** What `relkit dev` kept: a push to a user, one without a device, and a group's broadcast. */
const outboxPushes = (): InspectorOutboxPush[] => [
  outboxPush("dlv_1", { userId: "user_1", title: "Order ord_9 is on its way", body: "By DHL" }),
  outboxPush("dlv_2", { userId: "user_2", title: "Order ord_10 is on its way", noDevice: true }),
  {
    ...outboxPush("dlv_3", { userId: null, title: "The road is closed" }),
    notification: "orders.newCollection",
    audience: { group: "depot-cairo" },
  },
];

function outboxPush(
  id: string,
  {
    noDevice = false,
    ...push
  }: Pick<InspectorOutboxPush, "userId" | "title"> & { body?: string; noDevice?: boolean },
): InspectorOutboxPush {
  const hasDevice = !noDevice && push.userId !== null;
  return {
    id,
    notification: "orders.orderShipped",
    entry: "default",
    audience: null,
    device: hasDevice ? { id: "dev_1", platform: "web" } : null,
    noDevice,
    url: "/orders/ord_9",
    data: { orderId: "ord_9" },
    urgency: "active",
    ttlSeconds: 86_400,
    createdAt: at,
    ...push,
  };
}
