/** Tests for the `event-keys` rule: a channel event key that is not camelCase is kept and listed,
 * and renamed in the channel, its triggers and client handlers only with
 * `--accept-identity-change`. */
import { expect, test } from "bun:test";
import { eventKeysRule } from "../../../src/migration/code-rules/event-keys.js";
import { testContext } from "./fixture.js";

const channel = `import { defineChannel } from "relkit/realtime";
export const orderUpdates = defineChannel({
  params: z.object({ orderId: z.string() }),
  events: {
    "status.changed": z.object({ status: z.string() }),
    posted: z.string(),
  },
});
`;
const trigger = `export async function update(context) {
  await context.channels.orderUpdates.trigger({ orderId }, "status.changed", result);
  await context.channels.orderUpdates.trigger({ orderId }, "posted", "hi");
}
`;
const client = `import { useChannel } from "@relkit/client/react";
useChannel("orders.orderUpdates", { params: { orderId }, on: { "status.changed": refetch } });
`;
const sources = new Map([
  ["src/services/orders/channels/order-updates.channel.ts", channel],
  ["src/services/orders/functions/update.function.ts", trigger],
  ["src/web/orders.tsx", client],
]);
const run = (path: string, acceptIdentityChange: boolean) =>
  eventKeysRule.apply(
    { path, text: sources.get(path)! },
    testContext({ sources, acceptIdentityChange }),
  );

test("without --accept-identity-change the key stays and is listed with what is keyed by it", () => {
  const result = run("src/services/orders/channels/order-updates.channel.ts", false);
  expect(result.text).toBe(channel);
  expect(result.findings).toHaveLength(1);
  expect(result.findings[0]).toMatchObject({ line: 5, rule: "event-keys" });
  expect(result.findings[0]!.message).toContain("listeners and replay are keyed by it");
  expect(result.findings[0]!.message).toContain("statusChanged");
  expect(run("src/services/orders/functions/update.function.ts", false).text).toBe(trigger);
  expect(run("src/web/orders.tsx", false).text).toBe(client);
});

test("with --accept-identity-change the key is renamed in the channel, its trigger and client calls", () => {
  const renamed = run("src/services/orders/channels/order-updates.channel.ts", true);
  expect(renamed.findings).toEqual([]);
  expect(renamed.text).toBe(channel.replace('"status.changed":', "statusChanged:"));
  expect(run("src/services/orders/functions/update.function.ts", true).text).toBe(
    trigger.replace('"status.changed"', '"statusChanged"'),
  );
  expect(run("src/web/orders.tsx", true).text).toBe(
    client.replace('"status.changed":', "statusChanged:"),
  );
  const again = eventKeysRule.apply(
    { path: "src/services/orders/channels/order-updates.channel.ts", text: renamed.text },
    testContext({ acceptIdentityChange: true }),
  );
  expect(again).toEqual({ text: renamed.text, findings: [] });
});

test("a key one channel keeps is renamed nowhere and listed in the channel that would rename it", () => {
  const keeping = `import { defineChannel } from "relkit/realtime";
export const audit = defineChannel({
  events: { "status.changed": z.string(), statusChanged: z.string() },
});
`;
  const shared = new Map([...sources, ["src/services/audit/channels/audit.channel.ts", keeping]]);
  const apply = (path: string) =>
    eventKeysRule.apply(
      { path, text: shared.get(path)! },
      testContext({ sources: shared, acceptIdentityChange: true }),
    );
  const renaming = apply("src/services/orders/channels/order-updates.channel.ts");
  expect(renaming.text).toBe(channel);
  expect(renaming.findings).toHaveLength(1);
  expect(renaming.findings[0]!.message).toContain("another channel keeps the same key");
  expect(apply("src/services/audit/channels/audit.channel.ts").text).toBe(keeping);
  expect(apply("src/services/orders/functions/update.function.ts").text).toBe(trigger);
  expect(apply("src/web/orders.tsx").text).toBe(client);
});
