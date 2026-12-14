/**
 * `dependencies` on middleware and a raw route (design D9) against the stand-in registry: the handler
 * receives a typed client per declared name, nested by service, only for the declared kinds; a wrong
 * name is one error on the string; a raw handler without dependencies takes the request alone; the
 * handler-only middleware form is unchanged.
 */
import {
  defineMiddleware,
  defineRoute,
  defineRoutes,
  type RouteModuleContract,
} from "relkit/routes";
import { s } from "relkit/schema";

// Middleware calls a function; the call is typed by that function.
defineMiddleware("/orders/*", {
  dependencies: { functions: ["orders.getOrder"], cache: ["orders.prices"] },
  handler: async (context, next, relkit) => {
    const order = await relkit.functions.orders.getOrder({
      orderId: context.req.param("id") ?? "",
    });
    const total: number = order.total;
    const unit: number = await relkit.cache.orders.prices.getOrSet({ sku: "a" }, async () => 1);
    // @ts-expect-error the input comes from the function's schema
    await relkit.functions.orders.getOrder({ id: "a" });
    // @ts-expect-error a function that is not declared is not on the argument
    void relkit.functions.billing;
    void [total, unit, relkit.signal, relkit.env, relkit.auth, relkit.log, relkit.time];
    await next();
  },
});

// An undeclared kind is not on the argument.
defineMiddleware("/orders/*", {
  dependencies: { functions: ["orders.getOrder"] },
  handler: async (_context, next, relkit) => {
    // @ts-expect-error the middleware declares no cache
    void relkit.cache;
    // @ts-expect-error no default database unless `databases` lists "database"
    void relkit.database;
    await next();
  },
});

// `provides` and `dependencies` together.
defineMiddleware("/orders/*", {
  provides: s.object({ tenantId: s.string() }),
  dependencies: { databases: ["database"] },
  handler: async (_context, next, relkit) => {
    void relkit.database;
    await relkit.provide({ tenantId: "acme" });
    // @ts-expect-error provided data follows the schema
    await relkit.provide({ tenant: "acme" });
    await next();
  },
});

defineMiddleware("/orders/*", {
  dependencies: {
    // @ts-expect-error a wrong name is one error on the string
    functions: ["orders.missing"],
  },
  handler: async (_context, next) => next(),
});

// The handler-only form is unchanged.
defineMiddleware("*", async (_context, next, relkit) => {
  // @ts-expect-error the handler-only form has no clients
  void relkit.functions;
  await next();
});

// A raw route triggers a job.
const exportRoute = defineRoute({
  dependencies: { jobs: ["orders.exportOrders"] },
  handler: async (request, relkit) => {
    const run = await relkit.jobs.orders.exportOrders.trigger({ since: request.url });
    // @ts-expect-error the input comes from the task's schema
    await relkit.jobs.orders.exportOrders.trigger({ from: "2026" });
    // @ts-expect-error the route declares no functions
    void relkit.functions;
    return Response.json({ runId: run.runId });
  },
});
const isRaw: true = exportRoute.raw;
void isRaw;

// A raw route without dependencies is typed with the request alone.
defineRoute({
  // @ts-expect-error without dependencies the handler takes only the request
  handler: async (request: Request, relkit: object) => new Response(`${request.url}${relkit}`),
});

defineRoute({
  dependencies: {
    // @ts-expect-error a task's name is not a function's
    functions: ["orders.exportOrders"],
  },
  handler: async () => new Response("ok"),
});

// A route map entry declares dependencies; each entry is typed by its own list.
const withClients = defineRoutes({
  GET: "orders.getOrder",
  POST: {
    dependencies: { jobs: ["orders.exportOrders"] },
    handler: async (_request, relkit) => {
      await relkit.jobs.orders.exportOrders.trigger({ since: "2026" });
      // @ts-expect-error this entry declares no cache
      void relkit.cache;
      return new Response(null, { status: 202 });
    },
  },
  PUT: {
    dependencies: { functions: ["billing.charge"] },
    handler: async (_request, relkit) => new Response(await relkit.functions.billing.charge("a")),
  },
  DELETE: { handler: async (request) => new Response(request.method) },
});

defineRoutes({
  // @ts-expect-error a wrong name in a map entry is one error, on the entry
  POST: {
    dependencies: {
      jobs: ["orders.missing"],
    },
    handler: async () => new Response("ok"),
  },
});

// The generated route module check accepts raw handlers that take their clients, as `routes` and as
// a named method.
type AssertModule<Expected, Actual extends Expected> = Actual;
const exportRun = defineRoute({
  dependencies: { jobs: ["orders.exportOrders"] },
  handler: async (_request, relkit) =>
    Response.json(await relkit.jobs.orders.exportOrders.trigger({ since: "2026" })),
});
export type CheckedClientModules =
  | AssertModule<
      RouteModuleContract<{ routes: typeof withClients }>,
      { routes: typeof withClients }
    >
  | AssertModule<RouteModuleContract<{ POST: typeof exportRun }>, { POST: typeof exportRun }>;
