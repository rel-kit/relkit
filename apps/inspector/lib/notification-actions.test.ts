/** The requests the Notifications page makes of the bridge. */
import { expect, test } from "bun:test";
import type { InspectorApiClient } from "./api";
import {
  notificationDeliveries,
  previewNotification,
  sendTestNotification,
} from "./notification-actions";

const identity = { generationId: "generation-1", graphHash: "sha256:one" };

function recording(answer: object) {
  const calls: { path: string; body: Record<string, unknown> | undefined }[] = [];
  const client = {
    request: async (path: string, init: { body?: string } = {}) => {
      calls.push({ path, body: init.body === undefined ? undefined : JSON.parse(init.body) });
      return answer;
    },
  } as unknown as InspectorApiClient;
  return { client, calls };
}

test("a preview names its language only when one is chosen", async () => {
  const { client, calls } = recording({ preview: { locale: "ar" } });
  await previewNotification(client, identity, "orders.shipped", { orderId: "1" });
  const preview = await previewNotification(client, identity, "orders.shipped", {}, "ar");
  expect(preview.locale).toBe("ar");
  expect(calls[0]!.path).toBe("/_relkit/v1/actions/notifications/orders.shipped/preview");
  expect(calls[0]!.body).toMatchObject({ ...identity, input: { orderId: "1" } });
  expect(calls[0]!.body).not.toHaveProperty("locale");
  expect(calls[1]!.body).toMatchObject({ locale: "ar" });
});

test("a test send is confirmed and names one user", async () => {
  const { client, calls } = recording({ sent: { id: "n1", inbox: "stored", push: "off" } });
  const test = { input: {}, userId: "user_1", idempotencyKey: "key-1" };
  const sent = await sendTestNotification(client, identity, "orders.shipped", test);
  expect(sent.push).toBe("off");
  expect(calls[0]!.path).toBe("/_relkit/v1/actions/notifications/orders.shipped/send");
  expect(calls[0]!.body).toMatchObject({
    userId: "user_1",
    confirmed: true,
    idempotencyKey: "key-1",
  });
});

test("the deliveries are read for all notifications or for one", async () => {
  const { client, calls } = recording({ deliveries: { available: true, deliveries: [] } });
  await notificationDeliveries(client);
  await notificationDeliveries(client, { notificationId: "orders.shipped", limit: 5 });
  expect(calls.map(({ path }) => path)).toEqual([
    "/_relkit/v1/runtime/notifications/deliveries?limit=50",
    "/_relkit/v1/runtime/notifications/deliveries?limit=5&notification=orders.shipped",
  ]);
});
