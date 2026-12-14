/**
 * `defineRoutes(map)` (design D8) against the stand-in registry: a method takes a public function's
 * name, `{ target, …options }` or `{ handler, …options }`; `ALL` takes a handler only; a target and a
 * handler together, a private function and an unknown method are errors; each descriptor is typed by
 * its entry, so the response mapping and the target read the named function's schemas.
 */
import {
  defineRoutes,
  type FunctionRouteDescriptor,
  type RawHttpHandler,
  type RawRouteDescriptor,
} from "relkit/routes";
import type { createOrder, getOrder } from "./descriptors.js";

const routes = defineRoutes({
  GET: "orders.getOrder",
  POST: {
    target: "orders.createOrder",
    successStatus: 201,
    response: (order) => ({ headers: { location: `/orders/${order.orderId}` } }),
  },
  DELETE: { handler: async (request) => new Response(request.method) },
});
const get: FunctionRouteDescriptor<string, typeof getOrder, undefined> = routes.GET;
const post: FunctionRouteDescriptor<string, typeof createOrder, undefined> = routes.POST;
const raw: RawRouteDescriptor<string, (request: Request) => Promise<Response>> = routes.DELETE;
const isRaw: true = routes.DELETE.raw;
// @ts-expect-error The map has no PUT entry.
routes.PUT;
void [get, post, raw, isRaw];

// A raw entry's id is optional, and kept when written.
defineRoutes({ OPTIONS: { id: "route.options.orders", handler: () => new Response(null) } });

// ALL takes a handler.
const all = defineRoutes({ ALL: { handler: (() => new Response("ok")) as RawHttpHandler } });
const allRoute: RawRouteDescriptor<string, RawHttpHandler> = all.ALL;
void allRoute;

// @ts-expect-error ALL takes a handler only, not a function's name.
defineRoutes({ ALL: "orders.getOrder" });

// @ts-expect-error ALL takes a handler only, not a target.
defineRoutes({ ALL: { target: "orders.getOrder" } });

defineRoutes({
  // @ts-expect-error A route has a target or a handler, not both.
  PATCH: { target: "orders.getOrder", handler: () => new Response("ok") },
});

defineRoutes({
  // @ts-expect-error `orders` does not list `recalculate`, so it is not a route target.
  GET: "orders.recalculate",
});

defineRoutes({
  // @ts-expect-error A task's name is not a function's.
  POST: { target: "orders.exportOrders" },
});

defineRoutes({
  GET: {
    target: "orders.getOrder",
    // @ts-expect-error The response mapping reads the named function's output.
    response: (order) => ({ headers: { "x-missing": order.missing } }),
  },
});

defineRoutes({
  POST: {
    handler: () => new Response("ok"),
    // @ts-expect-error Options of a function route do not apply to a raw handler.
    successStatus: 201,
  },
});

defineRoutes({
  GET: "orders.getOrder",
  // @ts-expect-error A route map's keys are HTTP methods and ALL.
  FETCH: "orders.getOrder",
});

// A raw handler's parameter is the request, without an annotation.
defineRoutes({
  POST: {
    handler: async (request) => {
      // @ts-expect-error The parameter is a Request, not any.
      request.missing;
      return new Response(request.url);
    },
  },
});
