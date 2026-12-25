/** Descriptors the stand-in registry names. */
import { defineConstants, definePrompt } from "relkit";
import { defineAgentRuntime } from "relkit/agent-adapters";
import { defineAgent } from "relkit/agents";
import { defineCache } from "relkit/cache";
import { defineEvent } from "relkit/events";
import { defineError, defineFunction } from "relkit/functions";
import { defineChannel } from "relkit/realtime";
import { defineJob, defineTask } from "relkit/jobs";
import { defineNotification } from "relkit/notifications";
import { defineTransform } from "relkit/routes";
import { s } from "relkit/schema";
import { defineTool } from "relkit/tools";

export const createOrder = defineFunction({
  input: s.object({ sku: s.string() }),
  output: s.object({ orderId: s.string() }),
  handler: () => ({ orderId: "o-1" }),
});
export const getOrder = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ total: s.number() }),
  handler: () => ({ total: 1 }),
});
/** Internal to `orders`: the service does not list it. */
export const recalculate = defineFunction({
  input: s.object({}),
  output: s.number(),
  handler: () => 0,
});
export const charge = defineFunction({
  input: s.string(),
  output: s.string(),
  handler: (id) => id,
});
export const exportOrders = defineTask({
  id: "orders.export-orders",
  version: "1",
  input: s.object({ since: s.string() }),
  output: s.number(),
  handler: () => 0,
});
export const exportOrdersJob = defineJob({ name: "exportOrders", task: exportOrders });
export const prices = defineCache({ key: s.object({ sku: s.string() }), value: s.number() });
export const rateLimits = defineCache({ key: s.string(), value: s.number() });
export const orderUpdates = defineChannel({
  params: s.object({ orderId: s.string() }),
  events: { "status.changed": s.object({ status: s.string() }) },
});
export const orderPlaced = defineEvent({
  id: "orders.placed",
  version: 1,
  input: s.object({ orderId: s.string() }),
});
export const limits = defineConstants({ maxItems: 10 });
export const greeting = definePrompt("Hello");
/** A list-form function in the registry it reads from, as every application has. */
export const quote = defineFunction({
  input: s.object({ sku: s.string() }),
  output: s.number(),
  dependencies: { cache: ["orders.prices"] },
  handler: async (input, context) => (await context.cache.orders.prices.get(input)) ?? 0,
});
/** A cache whose values are not numbers, so a rate limit cannot count in it. */
export const labels = defineCache({ key: s.string(), value: s.string() });
export const lookupOrder = defineTool({
  target: getOrder,
  description: "Read an order",
  sideEffect: "read",
  approval: "never",
});
export const orderNotFound = defineError({
  id: "orders.not-found",
  data: s.object({ orderId: s.string() }),
  message: "Order not found",
});
export const toUpper = defineTransform({ id: "text.to-upper", schema: s.string() });
/** An agent whose stored ID has a kebab-case word; its name is `orders.orderSupport`. */
export const orderSupport = defineAgent({
  id: "orders.order-support",
  runtime: defineAgentRuntime({ adapterId: "echo", integrationId: "echo", options: {} }),
  model: "default",
  input: s.object({ message: s.string() }),
  output: s.object({ answer: s.string() }),
  instructions: "Answer.",
  tools: [],
  limits: { maxSteps: 2, maxToolCalls: 2, timeoutMs: 1_000 },
});
export const orderShipped = defineNotification({
  input: s.object({ orderId: s.string() }),
  content: ({ orderId }) => ({ title: `Order ${orderId} is on its way` }),
});
