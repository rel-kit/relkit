/**
 * An application with an inbox alone (Labs, design D10) has no push to deliver, and its server still
 * removes old rows: the worker does so when it starts and every hour after.
 * `packages/relkit/tests/notifications/worker-prune.test.ts` covers the limits on a test clock.
 */
import { expect, test } from "bun:test";
import { DIALECTS } from "./imported-service-dialects.ts";
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { eventually } from "./notifications-push-stub.ts";
import { notificationsServer, startBuilt } from "./notifications-server-fixture.ts";

/** The fixture's notification without its push, and no entry for one. */
const FILES = {
  "relkit.config.ts": PUSH_CONFIG.replace(/ {2}providers:.*\n/u, "").replace(
    /import \{ beacon.*\n/u,
    "",
  ),
  "src/services/orders/notifications/order-shipped.notification.ts": `
import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const orderShipped = defineNotification({
  input: s.object({ orderId: s.string(), carrier: s.string() }),
  content: ({ orderId }) => ({ title: "Order " + orderId + " shipped" }),
});
`,
};

test("a server with an inbox alone removes old rows, and one under api does not", async () => {
  const server = await notificationsServer(DIALECTS[0]!, {
    files: FILES,
    env: { RELKIT_WORKER_ROLE: "api" },
  });
  try {
    for (const orderId of ["old", "new"]) {
      const answer = await server.request("ada", "POST", "/ship", { to: "ada", orderId });
      expect(answer.status, server.output().slice(-2_000)).toBe(200);
    }
    const items = async () =>
      (await server.query("select title from alerts_items")).map(({ title }) => title);
    // Every row a day past the 90 days of the default retention, in the form the column has.
    await server.query(
      "update alerts_items set created_at = created_at - 91 * 86400000 where title = 'Order old shipped'",
    );
    await Bun.sleep(1_500);
    expect(await items()).toHaveLength(2);

    const worker = await startBuilt(server.root, {
      ...server.environment,
      RELKIT_WORKER_ROLE: "worker",
    });
    try {
      expect(await eventually(items, (titles) => titles.length === 1)).toEqual([
        "Order new shipped",
      ]);
    } finally {
      await worker.stop();
    }
  } finally {
    await server.stop();
  }
}, 300_000);
