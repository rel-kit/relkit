/**
 * The compiled fixture application of the notifications service with handlers that send: a function
 * that fails after its send when it is told to, an event function, middleware and a raw route. The
 * signed-in user is the one the cookie `user` names. It pushes, so a built server has push entries.
 */
import { PUSH_CONFIG, PUSH_PACKAGE } from "./notifications-push-adapters.ts";

/** A route module that gives a function to each method. */
export const routes = (methods: string) => `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ ${methods} });
`;

/** Better Auth, and a server that sends pushes, refuse to start without them. */
export const APPLICATION_ENV = {
  BEACON_KEY: "a-key-of-the-notification-tests",
  HERALD_KEY: "a-key-of-the-notification-tests",
  HERALD_IDENTITY_KEY: "an-identity-key-of-the-notification-tests",
  FLARE_KEY: "a-key-of-the-notification-tests",
  BETTER_AUTH_URL: "http://127.0.0.1:3000",
  BETTER_AUTH_SECRET: "a-secret-of-the-notification-tests",
};

/** The parts every server has beside the fixture application. */
export const APPLICATION_FILES: Readonly<Record<string, string>> = {
  ...PUSH_PACKAGE,
  "relkit.config.ts": PUSH_CONFIG,
  // The server builds Better Auth from the options, and this plugin answers for the session.
  "src/services/auth/instance.ts": `import { memoryAdapter } from "better-auth/adapters/memory";

interface Session {
  readonly session: { readonly id: string };
  readonly user: { readonly id: string; readonly email: string };
}

const cookieSession = {
  id: "cookie-session",
  hooks: {
    before: [
      {
        matcher: ({ path }: { readonly path: string }) => path === "/get-session",
        handler: async ({ headers }: { readonly headers: Headers }) => {
          const id = /(?:^|; )user=([^;]+)/u.exec(headers.get("cookie") ?? "")?.[1];
          if (id === undefined) return {};
          const session = { id: \`session-\${id}\`, token: \`token-\${id}\`, userId: id };
          return { response: { session, user: { id, email: \`\${id}@example.com\` } } };
        },
      },
    ],
  },
};

export const instance = {
  options: {
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    plugins: [cookieSession],
  },
  handler: async () => new Response(null, { status: 404 }),
  api: {},
  $Infer: {} as { readonly Session: Session },
};
`,
  "src/services/orders/functions/ship-order.function.ts": `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const shipOrder = defineFunction({
  input: s.object({
    to: s.union([s.string(), s.array(s.string())]),
    orderId: s.string(),
    idempotencyKey: s.string().optional(),
    fail: s.boolean().default(false),
  }),
  output: s.object({ receipts: s.array(s.unknown()) }),
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async ({ to, orderId, idempotencyKey, fail }, context) => {
    const input = { orderId, carrier: "Falcon Freight" };
    const key = idempotencyKey === undefined ? {} : { idempotencyKey };
    const sent = await context.notifications.orders.orderShipped.send({ to, input, ...key });
    if (fail) throw new Error("The label printer is offline.");
    return { receipts: Array.isArray(sent) ? [...sent] : [sent] };
  },
});
`,
  "src/services/orders/service.ts": `import { defineService } from "relkit/services";

export const orders = defineService({
  functions: ["orders.shipOrder", "orders.leaveParcel"],
  events: ["orders.parcelLeft"],
});
`,
  "src/services/orders/functions/leave-parcel.function.ts": `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const leaveParcel = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({}),
  dependencies: { events: ["orders.parcelLeft"] },
  handler: async ({ orderId }, context) => {
    await context.events.orders.parcelLeft.publish({ orderId });
    return {};
  },
});
`,
  "src/services/orders/functions/announce-order.function.ts": `import { defineEventFunction } from "relkit/events";

export const announceOrder = defineEventFunction({
  event: "orders.parcelLeft",
  delivery: "ephemeral",
  dependencies: { notifications: ["orders"] },
  handler: async ({ orderId }, context) => {
    const input = { orderId, carrier: "Falcon Freight" };
    await context.notifications.orders.orderShipped.send({ to: "event-user", input });
  },
});
`,
  "src/routes/ship/route.ts": routes('POST: "orders.shipOrder"'),
  "src/routes/leave/route.ts": routes('POST: "orders.leaveParcel"'),
  "src/routes/summary/route.ts": routes('GET: "alerts.getSummary"'),
  "src/routes/seen/route.ts": routes('POST: "alerts.markSeen"'),
  "src/routes/read/route.ts": routes('POST: "alerts.markRead"'),
  "src/routes/preference/route.ts": routes('POST: "alerts.setPreference"'),
  "src/routes/hook/route.ts": `import { defineRoute } from "relkit/routes";

export const POST = defineRoute({
  dependencies: { notifications: ["notifications.welcome"] },
  handler: async (_request, relkit) => {
    const { welcome } = relkit.notifications.notifications;
    const { id } = await welcome.send({ to: "raw-user", input: { name: "Raw" } });
    return Response.json({ id });
  },
});
`,
  "src/routes/visits/middleware.ts": `import { defineMiddleware } from "relkit/routes";

export const middleware = defineMiddleware("/visits", {
  dependencies: { notifications: ["notifications.welcome"] },
  handler: async (_context, next, relkit) => {
    const input = { name: "Visitor" };
    await relkit.notifications.notifications.welcome.send({ to: "middleware-user", input });
    await next();
  },
});
`,
  "src/routes/visits/route.ts": routes('POST: "notifications.greet"'),
};
