/**
 * `dependencies.hooks` and `context.props` against the stand-in registry of a package (design D6,
 * D7): a listed hook is typed from its schemas, an unlisted one is not on the context, and `props`
 * has the schema's output type in functions, tasks, event functions and middleware.
 */
import { defineEventFunction } from "relkit/events";
import { defineFunction } from "relkit/functions";
import { defineTask } from "relkit/jobs";
import { defineMiddleware } from "relkit/routes";
import { s } from "relkit/schema";

defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string(), note: s.string() }),
  dependencies: { hooks: ["moyasar.getCustomer", "moyasar.receiptNote"] },
  handler: async ({ orderId }, context) => {
    const customer = await context.hooks.moyasar.getCustomer({ orderId });
    const note: string = await context.hooks.moyasar.receiptNote({ orderId });
    // @ts-expect-error the hook takes its input schema's type
    await context.hooks.moyasar.getCustomer({ order: orderId });
    const currency: string = context.props.currency;
    const sandbox: boolean = context.props.sandbox;
    void [currency, sandbox];
    return { email: customer.email, note };
  },
});

defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  dependencies: { hooks: ["moyasar.receiptNote"] },
  handler: async ({ orderId }, context) => {
    // @ts-expect-error a hook that is not listed is not on the context
    void context.hooks.moyasar.getCustomer;
    return context.hooks.moyasar.receiptNote({ orderId });
  },
});

defineFunction({
  input: s.string(),
  output: s.string(),
  // @ts-expect-error a hook name must be registered
  dependencies: { hooks: ["moyasar.getCustomr"] },
  handler: (id) => id,
});

defineTask({
  id: "moyasar.settle",
  version: "1",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  dependencies: { hooks: ["moyasar.getCustomer"] },
  handler: async ({ orderId }, context) => {
    const customer = await context.hooks.moyasar.getCustomer({ orderId });
    return `${customer.email} ${context.props.currency}`;
  },
});

defineEventFunction({
  event: "moyasar_paid",
  handler: async (_payload, context) => {
    const currency: string = context.props.currency;
    void currency;
  },
});

defineMiddleware("*", async (_http, next, relkit) => {
  const sandbox: boolean = relkit.props.sandbox;
  void sandbox;
  await next();
});
