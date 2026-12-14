/**
 * A channel guard's context (design D9) against the stand-in registry: `{ request, auth }` without a
 * cast, plus a typed client per name the channel lists in `dependencies`, only for the declared kinds;
 * a wrong name is one error on the string; a guard written for the earlier untyped context still
 * compiles.
 */
import { defineChannel } from "relkit/realtime";
import { s } from "relkit/schema";

const params = s.object({ orderId: s.string() });
const events = { changed: s.object({ value: s.number() }) };

// Without dependencies the guard reads the request and the session.
defineChannel({
  params,
  events,
  client: {
    authorize: async ({ orderId }, context) => {
      const session = await context.auth.getSession();
      const url: string = context.request.url;
      // @ts-expect-error the channel declares no functions
      void context.functions;
      return session !== null && url.endsWith(orderId);
    },
  },
});

// Declared clients are typed by their descriptors.
defineChannel({
  params,
  events,
  dependencies: { functions: ["orders.getOrder"], databases: ["database"] },
  client: {
    authorize: async ({ orderId }, context) => {
      const order = await context.functions.orders.getOrder({ orderId });
      const total: number = order.total;
      void context.database;
      // @ts-expect-error the input comes from the function's schema
      await context.functions.orders.getOrder({ id: orderId });
      // @ts-expect-error a function that is not declared is not on the context
      void context.functions.billing;
      // @ts-expect-error the channel declares no cache
      void context.cache;
      return total > 0 && (await context.auth.getSession()) !== null;
    },
  },
});

// No default database unless `databases` lists "database".
defineChannel({
  params,
  events,
  dependencies: { functions: ["orders.getOrder"] },
  client: {
    authorize: (_params, context) => {
      // @ts-expect-error no default database unless `databases` lists "database"
      void context.database;
      return true;
    },
  },
});

defineChannel({
  params,
  events,
  dependencies: {
    // @ts-expect-error a wrong name is one error on the string
    functions: ["orders.missing"],
  },
  client: { authorize: () => true },
});

// A guard written for the earlier untyped context still compiles.
defineChannel({
  params,
  events,
  client: {
    authorize: async (_params, trusted: unknown) =>
      (trusted as { auth?: { getSession: () => Promise<object | null> } }).auth !== undefined,
  },
});
