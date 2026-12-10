/** A built application with no store: one event, one function that publishes it, one consumer. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { copyProject } from "../container/lifecycle.fixture.ts";

/**
 * Copies the minimal application and adds an orders service whose consumer has the given delivery.
 * @param delivery - Delivery of the event function, or `none` for an event without a consumer.
 * @returns The project root, owned by the lifecycle fixture's `roots`.
 */
export async function eventProject(delivery: "ephemeral" | "durable" | "none"): Promise<string> {
  const root = await copyProject();
  const files: Record<string, string> = {
    "src/orders/events/order-placed.event.ts": `import { defineEvent } from "relkit/events";
import { s as z } from "relkit/schema";

const orderPlaced = defineEvent({ id: "orders.placed", input: z.object({ orderId: z.string() }) });

declare global {
  namespace Relkit {
    interface EventRegistry {
      readonly "orders.placed": typeof orderPlaced;
    }
  }
}

export default orderPlaced;
`,
    "src/orders/functions/place-order.function.ts": `import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";
import orderPlaced from "../events/order-placed.event.js";

export default defineFunction({
  id: "orders.place",
  input: z.object({ orderId: z.string() }),
  output: z.object({ accepted: z.boolean() }),
  dependencies: { events: { orderPlaced } },
  handler: async (input, context) => {
    const result = await context.events.orderPlaced.publish(input);
    return { accepted: result.accepted };
  },
});
`,
    "src/orders/functions/record-order.function.ts": `import { appendFile } from "node:fs/promises";
import { defineEventFunction } from "relkit/events";

export default defineEventFunction({
  id: "orders.record",
  event: "orders.placed",
  delivery: "${delivery === "durable" ? "durable" : "ephemeral"}",
  handler: async (input) => {
    await appendFile(process.env.RELKIT_TEST_EVENT_FILE!, input.orderId + "\\n");
  },
});
`,
    "src/orders/service.ts": `import { defineService } from "relkit/services";
import orderPlaced from "./events/order-placed.event.js";
import placeOrder from "./functions/place-order.function.js";

// The event function is found by its file, not as a service member.
export default defineService({ functions: { placeOrder }, events: { orderPlaced } });
`,
    "src/routes/orders/route.ts": `import { defineRoute } from "relkit/routes";
import orders from "../../orders/service.js";

export const POST = defineRoute({ id: "orders.route", target: orders.placeOrder });
`,
  };
  if (delivery === "none") delete files["src/orders/functions/record-order.function.ts"];
  for (const [path, source] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), source);
  }
  return root;
}
