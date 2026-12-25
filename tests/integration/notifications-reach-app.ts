/** The application of the tests of what reaches a user: `GROUP_FILES` and a few cases of its own. */
import { GROUP_FILES } from "./notifications-groups-app.ts";
import { APPLICATION_FILES, routes } from "./notifications-server-app.ts";

const INSTANCE = "src/services/auth/instance.ts";
const SESSION = "if (id === undefined) return {};";

const notification = (name: string, push: string) => `
import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const ${name} = defineNotification({
  input: s.object({}),
  content: () => ({ title: "Parcel 27", body: "It left at noon." }),
  channels: { inbox: true, push: ${push} },
});
`;

/** The variable that names a folder with one file for each user whose session has ended. */
export const ENDED_SESSIONS = "ENDED_SESSIONS";

/** The files of the application. */
export const REACH_FILES: Readonly<Record<string, string>> = {
  ...GROUP_FILES,
  // The cookie stays in the browser, and the server knows its session no longer.
  [INSTANCE]: `import { existsSync } from "node:fs";
${APPLICATION_FILES[INSTANCE]!.replace(
  SESSION,
  `if (id === undefined || existsSync(process.env["${ENDED_SESSIONS}"] + "/" + id)) return {};`,
)}`,
  "src/services/orders/notifications/unseen.notification.ts": notification(
    "unseen",
    '{ after: "1 hour", unless: "seen", connection: "users" }',
  ),
  "src/services/orders/notifications/templated.notification.ts": notification(
    "templated",
    '{ connection: "users", provider: { template_id: "tpl_27" } as never }',
  ),
  "src/services/orders/errors/label-refused.error.ts": `import { defineError } from "relkit/functions";
import { s } from "relkit/schema";

export const labelRefused = defineError({
  id: "orders.label-refused",
  data: s.object({}),
  message: "The label was refused.",
  http: { status: 409 },
});
`,
  "src/services/orders/functions/print-label.function.ts": `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

/** Sends, and then returns its declared error when it is told to. */
export const printLabel = defineFunction({
  input: s.object({ to: s.string(), refuse: s.boolean() }),
  output: s.object({}),
  errors: ["orders.labelRefused"],
  dependencies: { notifications: ["orders.arrived"] },
  handler: async ({ to, refuse }, context) => {
    await context.notifications.orders.arrived.send({ to, input: { placed: "2026-12-24" } });
    if (refuse) return context.fail("orders.labelRefused", {});
    return {};
  },
});
`,
  "src/routes/label/route.ts": routes('POST: "orders.printLabel"'),
};

/** The files for a database that stores events: its handler fails once after its send, which is kept,
 * so the same event is delivered again. */
export const REDELIVERED_FILES: Readonly<Record<string, string>> = {
  "src/services/orders/errors/carrier-busy.error.ts": `import { defineError } from "relkit/functions";
import { s } from "relkit/schema";

export const carrierBusy = defineError({
  id: "orders.carrier-busy",
  data: s.object({}),
  message: "The carrier is busy.",
  retry: "later",
});
`,
  "src/services/orders/functions/tell-twice.function.ts": `import { defineEventFunction } from "relkit/events";

export const tellTwice = defineEventFunction({
  event: "orders.parcelLeft",
  delivery: "durable",
  retry: { maxAttempts: 2 },
  transaction: "per-call",
  errors: ["orders.carrierBusy"],
  dependencies: { notifications: ["orders"] },
  handler: async (_order, context) => {
    const { herald, quiet } = context.notifications.orders;
    const input = { placed: "2026-12-24" };
    const { event, delivery } = context.trigger;
    await herald.send({ to: ["fay", "gus"], input, idempotencyKey: event.instanceId });
    await quiet.send({ to: delivery.replayed ? "second-run" : "first-run", input });
    if (!delivery.replayed) context.fail("orders.carrierBusy", {});
  },
});
`,
};
