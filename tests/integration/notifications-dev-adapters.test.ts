/**
 * `relkit dev` with the entry `relkit add notification --provider` writes for each shipped adapter
 * (Labs, design D12 and D14): it starts without one variable of Firebase or OneSignal, and stores
 * the push in the local outbox.
 */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DIALECTS } from "./imported-service-dialects.ts";
import { eventually } from "./notifications-push-stub.ts";
import { notificationsDevServer } from "./notifications-server-fixture.ts";

const config = (adapter: string) => `import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";
import { ${adapter} } from "@relkit/${adapter}";

export default defineApp({
  id: "notifications-app",
  env: defineEnv({}),
  database: { default: sqlite() },
  providers: { push: { default: ${adapter}() } },
});
`;

const SHIPPED = "src/services/orders/notifications/order-shipped.notification.ts";
/** The fixture's notification, whose push does not wait for two minutes. */
const shipped = (
  await readFile(resolve("tests/compiler/fixtures/notifications", SHIPPED), "utf8")
).replace('{ after: "2 minutes", unless: "seen" }', "true");

test.each(["fcm", "onesignal"])(
  "%s starts without its variables, and a push is stored here",
  async (adapter) => {
    const prefix = adapter.toUpperCase();
    // A variable of this shell would hide that one is needed.
    expect(Object.keys(process.env).filter((name) => name.includes(prefix))).toEqual([]);
    const server = await notificationsDevServer(DIALECTS[0]!, {
      files: { "relkit.config.ts": config(adapter), [SHIPPED]: shipped },
    });
    try {
      const sent = { to: "ada", orderId: "ord_1" };
      const { status } = await server.request("ada", "POST", "/ship", sent);
      expect(status, server.output().slice(-2_000)).toBe(200);
      const outbox = join(server.root, ".relkit/state/push/outbox.json");
      const stored = await eventually(
        () => readFile(outbox, "utf8").catch(() => ""),
        (text) => text.includes("orders.orderShipped"),
      );
      expect(JSON.parse(stored)).toMatchObject({ pushes: [{ entry: "default", userId: "ada" }] });
      expect(server.output()).not.toContain("RELKIT_PROVIDER_ENV_MISSING");
    } finally {
      await server.stop();
    }
  },
  300_000,
);
