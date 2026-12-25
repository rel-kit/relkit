/** `relkit rename` also renames `dependencies` list entries and the handler context paths that name the target. */
import { expect, test } from "bun:test";
import { planRename } from "../../src/rename/rename-plan.js";

const sources = new Map(
  Object.entries({
    "src/services/orders/service.ts":
      'import { defineService } from "relkit";\nexport const orders = defineService({ functions: ["orders.place"] });\n',
    "src/services/orders/cache/prices.cache.ts":
      'import { defineCache } from "relkit/cache";\nexport const prices = defineCache({ key, value });\n',
    "src/services/orders/functions/place.function.ts": `import { defineFunction } from "relkit";
export const place = defineFunction({
  dependencies: { cache: ["orders.prices"] },
  handler: async (_, context) => context.cache.orders.prices.get("a"),
});
`,
  }),
);

test("a cache rename renames its dependency list entry and handler path", () => {
  const plan = planRename(sources, { kind: "cache", from: "orders.prices", to: "orders.rates" });
  if ("code" in plan) throw new Error(plan.message);
  const place = plan.files.get("src/services/orders/functions/place.function.ts");
  expect(place).toContain('dependencies: { cache: ["orders.rates"] }');
  expect(place).toContain('context.cache.orders.rates.get("a")');
  expect(plan.lines.map(({ text }) => text)).toContain('"orders.prices" becomes "orders.rates"');
});

/** A notification with each place its name is written, beside a function that shares its word. */
const notified = new Map(
  Object.entries({
    "src/services/orders/service.ts":
      'import { defineService } from "relkit";\nexport const orders = defineService({ functions: ["orders.shipped"] });\n',
    "src/services/orders/functions/shipped.function.ts":
      'import { defineFunction } from "relkit";\nexport const shipped = defineFunction({ handler });\n',
    "src/services/orders/notifications/shipped.notification.ts":
      'import { defineNotification } from "relkit/notifications";\nexport const shipped = defineNotification({ input, content });\n',
    "src/services/orders/functions/ship.function.ts": `import { defineFunction } from "relkit";
export const ship = defineFunction({
  dependencies: { functions: ["orders.shipped"], notifications: ["orders.shipped"] },
  handler: async (_, context) => {
    await context.functions.orders.shipped({});
    const { send } = context.notifications.orders.shipped;
    return context.notifications.orders.shipped.cancel("a");
  },
});
`,
    "src/mute.tsx": `import { useNotificationPreferences } from "@relkit/client/react";
const { set } = useNotificationPreferences();
const choice = { notification: "orders.shipped", channel: "push", enabled: false };
export const mute = () => set("orders.shipped", "push", false);
const other = open("orders.shipped");
`,
  }),
);

test("a notification rename changes every place that names it, and no function of that name", () => {
  const plan = planRename(notified, {
    kind: "notification",
    from: "orders.shipped",
    to: "orders.sentOut",
  });
  if ("code" in plan) throw new Error(plan.message);
  const folder = "src/services/orders";
  expect(plan.move).toEqual({
    from: `${folder}/notifications/shipped.notification.ts`,
    to: `${folder}/notifications/sent-out.notification.ts`,
  });
  expect(plan.files.get(`${folder}/notifications/sent-out.notification.ts`)).toContain(
    "export const sentOut = defineNotification(",
  );
  const ship = plan.files.get(`${folder}/functions/ship.function.ts`);
  expect(ship).toContain(
    'dependencies: { functions: ["orders.shipped"], notifications: ["orders.sentOut"] }',
  );
  expect(ship).toContain("context.functions.orders.shipped({})");
  expect(ship).toContain("const { send } = context.notifications.orders.sentOut;");
  expect(ship).toContain('context.notifications.orders.sentOut.cancel("a")');
  const mute = plan.files.get("src/mute.tsx");
  expect(mute).toContain('{ notification: "orders.sentOut", channel: "push"');
  expect(mute).toContain('set("orders.sentOut", "push", false)');
  expect(mute).toContain('open("orders.shipped")');
  expect(plan.files.has(`${folder}/service.ts`)).toBe(false);
  expect(plan.keyedBy).toContain("keyed by the notification's ID");
});
