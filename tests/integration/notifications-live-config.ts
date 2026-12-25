/** A notifications application whose inbox is live, over Redis: its configuration, and its files. */
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { routes } from "./notifications-server-app.ts";

/** Files that turn the live channel on, which the fixture application has off. */
export const LIVE_CONFIG: Readonly<Record<string, string>> = {
  "relkit.config.ts": PUSH_CONFIG.replace(
    "\n\nexport",
    '\nimport { redis } from "@relkit/redis";\n\nexport',
  ).replace("  providers:", "  cache: { default: redis() },\n  providers:"),
  "src/services/alerts/service.ts": `import { defineNotificationsService } from "relkit/notifications";

export const alerts = defineNotificationsService();
`,
};

/**
 * The live application's files: a channel of its own, a function that sends to it beside a
 * notification, and a stream without an end.
 */
export const LIVE_FILES: Readonly<Record<string, string>> = {
  ...LIVE_CONFIG,
  "src/services/orders/channels/packing.channel.ts": `import { defineChannel } from "relkit/realtime";
import { s } from "relkit/schema";

export const packing = defineChannel({
  params: s.object({ orderId: s.string() }),
  events: { packed: s.object({}) },
  client: { public: true },
});
`,
  "src/services/orders/functions/pack-order.function.ts": `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

/** Sends the notification first and then its own event, stays open after both, and may then fail. */
export const packOrder = defineFunction({
  input: s.object({ to: s.string(), orderId: s.string(), fail: s.string() }),
  output: s.object({}),
  errors: ["orders.printerOffline"],
  dependencies: { notifications: ["orders.orderShipped"], channels: ["orders.packing"] },
  handler: async ({ to, orderId, fail }, context) => {
    const input = { orderId, carrier: "Falcon Freight" };
    await context.notifications.orders.orderShipped.send({ to, input });
    await context.channels.orders.packing.trigger({ orderId }, "packed", {});
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    if (fail === "throw") throw new Error("The label printer is offline.");
    if (fail === "declared") return context.fail("orders.printerOffline", {});
    return {};
  },
});
`,
  "src/services/orders/errors/printer-offline.error.ts": `import { defineError } from "relkit/functions";
import { s } from "relkit/schema";

export const printerOffline = defineError({
  id: "orders.printer-offline",
  data: s.object({}),
  message: "The label printer is offline.",
  http: { status: 409 },
});
`,
  "src/services/orders/functions/watch-packing.function.ts": `import { defineFunction, streamOf } from "relkit/functions";
import { s } from "relkit/schema";

/** Has no end of its own, as a feed has none. */
export const watchPacking = defineFunction({
  input: s.object({}),
  output: streamOf(s.object({ beat: s.number() })),
  handler: async function* () {
    for (let beat = 0; ; beat += 1) {
      yield { beat };
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  },
});
`,
  "src/routes/watch/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "orders.watchPacking", stream: { format: "sse" } },
});
`,
  "src/routes/pack/route.ts": routes('POST: "orders.packOrder"'),
};
