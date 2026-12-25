/**
 * The notification actions and reads of the bridge (Labs, design D16), with an authority that
 * records its calls: a test send needs the dialog's confirmation, a broadcast has none, and the
 * history has the input without its sensitive fields.
 */
import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import {
  INSPECTOR_API_PATHS,
  inspectorApiReference,
  installInspectorEndpoints,
  type InspectorNotification,
  type InspectorNotificationActionService,
  type InspectorNotificationSendRequest,
} from "../../../src/inspector-api/index.ts";
import { SchemaValidationError } from "../../../src/schema/index.ts";
import { identity, post } from "./actions-fixtures.ts";

const SHIPPED: InspectorNotification = {
  id: "orders.shipped",
  broadcast: false,
  channels: ["inbox", "push"],
  preference: "optOut",
  urgency: "active",
  sensitiveFields: ["carrier"],
  locales: ["en"],
  defaultLocale: "en",
  push: {
    destination: "outbox",
    entry: "default",
    adapter: "fcm",
    after: null,
    unless: null,
    ttl: null,
  },
};
const text = { title: "Shipped", body: "Order 1", url: null, imageUrl: null, data: {} };
const input = { orderId: "ord_1", carrier: "Falcon Freight", body: "Leave it at the door" };

/** The nodes of the graph: the form of the first has a field named `body`. */
const nodes = [
  {
    kind: "notification",
    id: "orders.shipped",
    domainId: "orders",
    channels: ["inbox", "push"],
    urgency: "active",
    broadcast: false,
    input: { type: "object", properties: { orderId: {}, body: { type: "string" } } },
    examples: [{ name: "dhl", input }],
  },
  {
    kind: "notification",
    id: "orders.news",
    domainId: "orders",
    channels: ["push"],
    urgency: "passive",
    broadcast: true,
    input: { type: "object" },
  },
];

function application() {
  const sends: InspectorNotificationSendRequest[] = [];
  const audits: Record<string, unknown>[] = [];
  const notifications: InspectorNotificationActionService = {
    describe: (id) => {
      if (id === "orders.shipped") return SHIPPED;
      return id === "orders.news"
        ? { ...SHIPPED, id, broadcast: true, channels: ["push"] }
        : undefined;
    },
    preview: ({ input: given }) => {
      if (typeof (given as { orderId?: unknown }).orderId !== "string")
        throw new SchemaValidationError([{ message: "Expected text", path: ["orderId"] }]);
      return { locale: "en", inbox: text, push: null };
    },
    send: (request) => {
      sends.push(request);
      return { id: "item-1", inbox: "stored", push: "queued" };
    },
    outbox: () => ({ available: true, pushes: [] }),
    deliveries: (asked) => ({ available: true, deliveries: [], ...{ asked } }),
  };
  const app = new Hono();
  installInspectorEndpoints(app, {
    getActiveGeneration: () => ({
      ...identity,
      graph: { contractVersion: 1, nodes, edges: [] },
      actions: { notifications, audit: (record) => void audits.push({ ...record }) },
    }),
  });
  const act = async (id: string, action: "preview" | "send", extra: Record<string, unknown>) => {
    const response = await post(app, `/actions/notifications/${id}/${action}`, {
      ...identity,
      idempotencyKey: crypto.randomUUID(),
      ...extra,
    });
    return { status: response.status, body: (await response.json()) as Record<string, any> };
  };
  const read = async (path: string) => {
    const response = await app.request(`/_relkit/v1${path}`);
    return { status: response.status, body: (await response.json()) as Record<string, any> };
  };
  return { act, read, sends, audits };
}

describe("notification.preview", () => {
  test("answers each channel's text, sends nothing and is in the history", async () => {
    const { act, sends, audits } = application();
    const { status, body } = await act("orders.shipped", "preview", { input });
    expect(status).toBe(200);
    expect(body.preview).toEqual({ locale: "en", inbox: text, push: null });
    expect(sends).toEqual([]);
    expect(audits).toMatchObject([{ action: "notification.preview", outcome: "applied" }]);
  });

  test("an invalid input answers the path of the field", async () => {
    const { act } = application();
    const { status, body } = await act("orders.shipped", "preview", { input: {} });
    expect(status).toBe(409);
    expect(body.cause).toMatchObject({ code: "validation", issues: [{ path: ["orderId"] }] });
  });

  test("a broadcast is previewed, and an unknown notification is not found", async () => {
    const { act } = application();
    expect((await act("orders.news", "preview", { input })).status).toBe(200);
    expect((await act("orders.gone", "preview", { input })).status).toBe(404);
  });
});

describe("notification.send", () => {
  const confirmed = { input, userId: "ada", confirmed: true };

  test("without the confirmation nothing is sent", async () => {
    const { act, sends, audits } = application();
    const { status, body } = await act("orders.shipped", "send", { input, userId: "ada" });
    expect(status).toBe(428);
    expect(body.error).toBe("RELKIT_INSPECTOR_NOTIFICATION_SEND_UNCONFIRMED");
    expect(sends).toEqual([]);
    expect(audits).toMatchObject([{ action: "notification.send", outcome: "rejected" }]);
  });

  test("a broadcast is refused with a code", async () => {
    const { act, sends } = application();
    const { status, body } = await act("orders.news", "send", confirmed);
    expect(status).toBe(409);
    expect(body.error).toBe("RELKIT_INSPECTOR_NOTIFICATION_BROADCAST");
    expect(sends).toEqual([]);
  });

  test("a user ID that is no text, or has more than 255 characters, is refused", async () => {
    const { act, sends } = application();
    for (const userId of [undefined, "", 7, "a".repeat(256)])
      expect((await act("orders.shipped", "send", { ...confirmed, userId })).status).toBe(400);
    expect(sends).toEqual([]);
  });

  test("a confirmed one is sent, and the history hides its sensitive fields", async () => {
    const { act, sends, audits } = application();
    const { status, body } = await act("orders.shipped", "send", confirmed);
    expect(status).toBe(200);
    expect(body.sent).toEqual({ id: "item-1", inbox: "stored", push: "queued" });
    expect(sends).toMatchObject([{ notificationId: "orders.shipped", userId: "ada", input }]);
    expect(audits).toMatchObject([
      { outcome: "applied", input: { orderId: "ord_1", carrier: "[REDACTED]" } },
    ]);
    expect(JSON.stringify([body, audits])).not.toContain("Falcon Freight");
  });
});

describe("the reads", () => {
  test("one notification has its form with every field, and its examples", async () => {
    const { read } = application();
    const { body } = await read("/runtime/notifications/orders.shipped");
    expect(body.notification).toMatchObject({
      id: "orders.shipped",
      push: { destination: "outbox" },
      input: { properties: { body: { type: "string" } } },
      examples: [{ name: "dhl", input }],
    });
    expect((await read("/runtime/notifications/orders.gone")).status).toBe(404);
  });

  test("the outbox and the deliveries, of all notifications or of one", async () => {
    const { read } = application();
    expect((await read("/runtime/notifications/outbox")).body.outbox.available).toBe(true);
    const all = await read("/runtime/notifications/deliveries");
    expect(all.body.deliveries).toMatchObject({ available: true, asked: { limit: 50 } });
    const one = await read("/runtime/notifications/deliveries?notification=orders.news&limit=5");
    expect(one.body.deliveries.asked).toEqual({ notificationId: "orders.news", limit: 5 });
    for (const limit of ["0", "201", "x"])
      expect((await read(`/runtime/notifications/deliveries?limit=${limit}`)).status).toBe(400);
  });

  test("the graph lists the notifications with their channels", async () => {
    const { read } = application();
    expect((await read("/notifications")).body.items).toMatchObject([
      { id: "orders.shipped", channels: ["inbox", "push"], broadcast: false, urgency: "active" },
      { id: "orders.news", broadcast: true },
    ]);
  });

  test("an application without the service says so", async () => {
    const app = new Hono();
    installInspectorEndpoints(app, { getActiveGeneration: () => ({ ...identity, actions: {} }) });
    const response = await app.request("/_relkit/v1/runtime/notifications/deliveries");
    const { deliveries } = (await response.json()) as Record<string, any>;
    expect(deliveries).toMatchObject({ available: false, deliveries: [] });
    expect(deliveries.reason).toContain("defineNotificationsService");
  });
});

test("the paths are advertised and described", async () => {
  const paths = INSPECTOR_API_PATHS.filter((path) => path.includes("/notifications"));
  expect(paths.map((path) => path.replace("/_relkit/v1", "")).sort()).toEqual([
    "/actions/notifications/:id/preview",
    "/actions/notifications/:id/send",
    "/notifications",
    "/notifications/:id",
    "/runtime/notifications/:id",
    "/runtime/notifications/deliveries",
    "/runtime/notifications/outbox",
  ]);
  const reference = await inspectorApiReference();
  expect(
    reference.find(({ path }) => path.endsWith("/actions/notifications/:id/send"))?.summary,
  ).toBe("Send a notification to one user as a test, once confirmed");
});
