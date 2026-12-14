/**
 * `context.fail` (design D11) against the stand-in registry: it takes only the names a definition
 * lists, types the data by that error's schema, and returns `never`.
 */
import { defineEventFunction } from "relkit/events";
import { defineFunction } from "relkit/functions";
import { defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { orderNotFound } from "./descriptors.js";

const input = s.object({ orderId: s.string() });
const output = s.object({ total: s.number() });

// A listed name with its data compiles, and `return` keeps the output type.
defineFunction({
  input,
  output,
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    if (orderId === "") return context.fail("orders.notFound", { orderId });
    return { total: 1 };
  },
});

// An unlisted name is one error on the name; wrong data is one error on the data.
defineFunction({
  input,
  output,
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    if (orderId === "a")
      // @ts-expect-error `billing.declined` is not listed.
      return context.fail("billing.declined", { orderId });
    // @ts-expect-error `orderId` is a string in the error's schema.
    if (orderId === "b") return context.fail("orders.notFound", { orderId: 1 });
    return { total: 1 };
  },
});

// Without a listed name there is no `fail`; an imported error alone does not give one.
defineFunction({
  input,
  output,
  errors: [orderNotFound],
  handler: async ({ orderId }, context) => {
    // @ts-expect-error No error is listed by name.
    context.fail("orders.notFound", { orderId });
    return { total: 1 };
  },
});

// The call is `never`: code after it is unreachable, and narrowing sees it once the callee has a
// declared type (TypeScript does not narrow on an inferred `context`, decided in task 1.3).
defineFunction({
  input,
  output,
  errors: ["orders.notFound", orderNotFound],
  handler: async ({ orderId }, context) => {
    const raise: typeof context.fail = context.fail;
    const found: { total: number } | undefined = orderId === "" ? undefined : { total: 1 };
    if (found === undefined) raise("orders.notFound", { orderId });
    const total: number = found.total;
    const unreachable: string = context.fail("orders.notFound", { orderId });
    void unreachable;
    return { total };
  },
});

// Tasks and event functions get the same `fail`.
defineTask({
  id: "orders.settle",
  version: "1",
  input,
  output: s.number(),
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    if (orderId === "") return context.fail("orders.notFound", { orderId });
    // @ts-expect-error `billing.declined` is not listed.
    if (orderId === "a") return context.fail("billing.declined", { orderId });
    return 1;
  },
});
defineEventFunction({
  id: "orders.on-placed-fail",
  event: "orders.orderPlaced",
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    // @ts-expect-error `orderId` is a string in the error's schema.
    if (orderId === "b") context.fail("orders.notFound", { orderId: 2 });
    context.fail("orders.notFound", { orderId });
  },
});
