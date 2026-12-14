/** Supplies native receiver-owned event and nested publication descriptors for actual paired source compilation. */
export const commerceEventSources = {
  "examples/commerce/src/services/orders/events/layout-created.event.ts": `/** Declares the native event contract consumed by a different service. */
import { defineEvent } from "relkit/events";
import { s } from "relkit/schema";
export const layoutCreated = defineEvent({ id: "orders.layout-created", input: s.object({ orderId: s.string().min(1) }) });
`,
  "examples/commerce/src/services/orders/functions/layout-publish.function.ts": `/** Publishes only its compiler-declared event through the native generated context. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
export const layoutPublish = defineFunction({ id: "orders.layout-publish", input: s.object({ orderId: s.string().min(1) }), output: s.void(), dependencies: { events: ["orders.layoutCreated"] },
  handler: async (input, context) => { await context.events.orders.layoutCreated.publish(input); return undefined; },
});
`,
  "examples/commerce/src/services/orders/functions/layout-nested.function.ts": `/** Invokes the original native publisher, by name, while retaining nested invocation authority. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
export const layoutNested = defineFunction({ id: "orders.layout-nested", input: s.object({ orderId: s.string().min(1) }), output: s.void(), dependencies: { functions: ["orders.layoutPublish"] },
  handler: (input, context) => context.functions.orders.layoutPublish(input),
});
`,
  "examples/commerce/src/services/receipts/functions/layout-delivery.function.ts": `/** Keeps delivery ownership with the receiver instead of the event publisher. */
import { defineEventFunction } from "relkit/events";
export const layoutDelivery = defineEventFunction({ id: "receipts.layout-delivery", event: "orders.layoutCreated", delivery: "ephemeral", concurrency: 2, timeoutMs: 3000,
  handler: (input, context) => { context.log.info("layout.delivery", { orderId: input.orderId }); },
});
`,
} as const;
