/**
 * `http.override` (design D8): a route's `request` that maps the fields it lists and leaves every
 * other input field inferred. A key that is not a field of the target's input is one error on that
 * key where the route map gives the target, and an error on `request` in `defineRoute`, where the
 * target is inferred from the same object. `http.input` is unchanged.
 */
import { defineRoute, defineRoutes, http } from "relkit/routes";
import { createOrder } from "./descriptors.js";

defineRoutes({
  POST: { target: "orders.createOrder", request: http.override({ sku: http.header("x-sku") }) },
  GET: { target: "orders.getOrder", request: http.override({ orderId: http.query("id") }) },
});

defineRoutes({
  POST: {
    target: "orders.createOrder",
    request: http.override({
      sku: http.header("x-sku"),
      // @ts-expect-error `note` is not a field of `orders.createOrder`'s input.
      note: http.header("x-note"),
    }),
  },
});

// `http.input` keeps taking any fields: it replaces inference as a whole.
defineRoutes({
  POST: { target: "orders.createOrder", request: http.input({ sku: http.body("sku") }) },
});

defineRoute({ target: createOrder, request: http.override({ sku: http.header("x-sku") }) });

defineRoute({
  target: createOrder,
  // @ts-expect-error `note` is not a field of the target's input.
  request: http.override({ note: http.header("x-note") }),
});
