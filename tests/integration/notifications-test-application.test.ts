/**
 * The notifications service in a test application with push entries (Labs, design D12): a device
 * registers and a send waits as it does on a server, and no entry is started, so none of their
 * variables is needed.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { PUSH_CONFIG, PUSH_PACKAGE } from "./notifications-push-adapters.ts";
import { notificationsApp, type NotificationsApp } from "./notifications-service-fixture.ts";

/** The fixture's function, which answers what became of the push. */
const SHIP_ORDER = `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const shipOrder = defineFunction({
  input: s.object({ orderId: s.string(), userId: s.string() }),
  output: s.string(),
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async ({ orderId, userId }, context) => {
    const input = { orderId, carrier: "DHL" };
    const receipt = await context.notifications.orders.orderShipped.send({ to: userId, input });
    return receipt.channels.push;
  },
});
`;

let app: NotificationsApp;
beforeAll(async () => {
  app = await notificationsApp({
    ...PUSH_PACKAGE,
    "relkit.config.ts": PUSH_CONFIG,
    "src/services/orders/functions/ship-order.function.ts": SHIP_ORDER,
  });
}, 300_000);
afterAll(() => app?.close());
registerCommandCleanup();

test("a send to a user with a device is queued", async () => {
  app.signIn("ada");
  const device = {
    installationId: crypto.randomUUID(),
    adapter: "beacon",
    platform: "web",
    address: { kind: "token", token: "ada" },
  };
  expect(await app.call<object>("registerDevice", device)).toEqual({});
  expect(await app.shipOrder({ orderId: "ord_1", userId: "ada" })).toBe("queued");
  expect(await app.shipOrder({ orderId: "ord_1", userId: "bo" })).toBe("noDevice");
});

test("an adapter no entry uses is refused by name", async () => {
  await expect(
    app.call("registerDevice", {
      installationId: crypto.randomUUID(),
      adapter: "fcm",
      platform: "web",
      address: { kind: "token", token: "other" },
    }),
  ).rejects.toMatchObject({ status: 409 });
});
