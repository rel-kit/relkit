/**
 * References by name (design D10) against the stand-in registry: each option takes the name of the
 * kind it accepts, reports a name of another kind as one error on the string, and still takes the
 * earlier form.
 */
import { langchain } from "@relkit/langchain";
import { defineAgent } from "relkit/agents";
import { defineEventFunction } from "relkit/events";
import { defineFunction } from "relkit/functions";
import { defineJob, defineTask } from "relkit/jobs";
import { defineRoute, http } from "relkit/routes";
import { s } from "relkit/schema";
import { defineTool } from "relkit/tools";
import {
  exportOrders,
  getOrder,
  lookupOrder,
  orderNotFound,
  rateLimits,
  toUpper,
} from "./descriptors.js";

// defineJob({ task }): a task's name, its schemas typed from the task.
const byName = defineJob({
  name: "exportByName",
  task: "orders.exportOrders",
  schedules: [{ id: "nightly", cron: "0 0 * * *", timezone: "UTC", input: { since: "a" } }],
});
const since: string = byName.input["~standard"].types!.input.since;
void since;
defineJob({
  name: "badSchedule",
  task: "orders.exportOrders",
  // @ts-expect-error The task's input has `since` as a string.
  schedules: [{ id: "nightly", cron: "0 0 * * *", timezone: "UTC", input: { since: 1 } }],
});
defineJob({
  name: "wrongKind",
  // @ts-expect-error A function's name is not a task's.
  task: "orders.getOrder",
});
defineJob({ name: "imported", task: exportOrders });

// defineTool({ target }): a function's name, with its input in the hooks.
defineTool({
  target: "orders.getOrder",
  description: "Read an order",
  sideEffect: "read",
  approval: "never",
  onBefore: (input) => ({ orderId: input.orderId.toUpperCase() }),
});
defineTool({
  // @ts-expect-error A task's name is not a function's.
  target: "orders.exportOrders",
  description: "Export",
  sideEffect: "read",
  approval: "never",
});
defineTool({
  target: getOrder,
  description: "Read an order",
  sideEffect: "read",
  approval: "never",
});

// defineAgent({ tools }): tools' names, mixed with imported tools.
defineAgent({
  id: "orders.assistant",
  runtime: langchain(),
  input: s.string(),
  output: s.string(),
  instructions: "Answer.",
  tools: ["orders.lookupOrder", lookupOrder],
  limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1_000 },
});
defineAgent({
  id: "orders.wrong-tool",
  runtime: langchain(),
  input: s.string(),
  output: s.string(),
  instructions: "Answer.",
  // @ts-expect-error A function's name is not a tool's.
  tools: ["orders.getOrder"],
  limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1_000 },
});

// rateLimit.store: the name of a cache whose values are numbers.
const limit = (store: "orders.rateLimits" | typeof rateLimits) =>
  defineRoute({
    target: getOrder,
    rateLimit: { limit: 1, windowMs: 1_000, key: http.constant("all"), store },
  });
limit("orders.rateLimits");
limit(rateLimits);
defineRoute({
  target: getOrder,
  // @ts-expect-error The values of `orders.labels` are strings, so a rate limit cannot count in it.
  rateLimit: { limit: 1, windowMs: 1_000, key: http.constant("all"), store: "orders.labels" },
});
defineRoute({
  target: getOrder,
  // @ts-expect-error A task's name is not a cache's.
  rateLimit: { limit: 1, windowMs: 1_000, key: http.constant("all"), store: "orders.exportOrders" },
});

// http.transform: a transform's name, its stored ID, or the transform.
const upper: string = http.transform("text.toUpper", http.query("q")) as unknown as string;
void upper;
http.transform("text.to-upper", http.query("q"));
http.transform(toUpper, http.query("q"));
http.transform(
  // @ts-expect-error A function's name is not a transform's.
  "orders.getOrder",
  http.query("q"),
);

// errors: declared errors' names, mixed with imported errors.
defineFunction({
  input: s.object({}),
  output: s.object({}),
  errors: ["orders.notFound"],
  handler: () => ({}),
});
defineTask({
  id: "orders.cleanup",
  version: "1",
  input: s.object({}),
  output: s.number(),
  errors: ["orders.notFound", orderNotFound],
  handler: () => 0,
});
defineFunction({
  input: s.object({}),
  output: s.object({}),
  // @ts-expect-error A function's name is not an error's.
  errors: ["orders.getOrder"],
  handler: () => ({}),
});

// defineEventFunction({ event }): the event's name or its stored ID, with the same input.
defineEventFunction({
  id: "orders.on-placed-by-name",
  event: "orders.orderPlaced",
  handler: async (input) => void input.orderId.toUpperCase(),
});
defineEventFunction({
  id: "orders.on-placed-by-id",
  event: "orders.placed",
  handler: async (input) => void input.orderId.toUpperCase(),
});
defineEventFunction({
  id: "orders.on-wrong",
  // @ts-expect-error A function's name is not an event's.
  event: "orders.getOrder",
  handler: async () => {},
});
