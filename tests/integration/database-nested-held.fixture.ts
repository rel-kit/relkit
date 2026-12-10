/**
 * A built application with a SQLite `relkit/database` service and an ephemeral event: a function
 * that publishes, writes a row and calls a nested function that publishes, writes and may fail.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { copyProject } from "../container/lifecycle.fixture.ts";

/**
 * Copies the minimal application and adds the store and orders services.
 * @returns The project root, owned by the lifecycle fixture's `roots`.
 */
export async function nestedHeldProject(): Promise<string> {
  const root = await copyProject();
  const files: Record<string, string> = {
    "relkit.config.ts": `import { defineApp, defineEnv } from "relkit";
import { sqlite } from "relkit/database";

export default defineApp({ id: "nested-held-app", env: defineEnv({}), database: { default: sqlite() } });
`,
    "src/store/entities/order.entity.ts": `import { defineEntity } from "relkit/database";

export const Order = defineEntity("Order", (t) => ({ id: t.id(), number: t.string().unique() }));
`,
    "src/store/service.ts": `import { defineDatabase } from "relkit/database";
import { Order } from "./entities/order.entity.js";

export default defineDatabase({ entities: { orders: Order } });
`,
    "src/orders/events/order-placed.event.ts": `import { defineEvent } from "relkit/events";
import { s as z } from "relkit/schema";

const orderPlaced = defineEvent({ id: "orders.placed", input: z.object({ number: z.string() }) });

declare global {
  namespace Relkit {
    interface EventRegistry {
      readonly "orders.placed": typeof orderPlaced;
    }
  }
}

export default orderPlaced;
`,
    "src/orders/functions/record-order.function.ts": `import { appendFile } from "node:fs/promises";
import { defineEventFunction } from "relkit/events";

export default defineEventFunction({
  id: "orders.record",
  event: "orders.placed",
  delivery: "ephemeral",
  handler: async (input) => {
    await appendFile(process.env.RELKIT_TEST_EVENT_FILE!, input.number + "\\n");
  },
});
`,
    "src/orders/functions/audit.function.ts": `import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";
import orderPlaced from "../events/order-placed.event.js";

// The nested call: publishes and writes, then fails when asked.
export default defineFunction({
  id: "orders.audit",
  input: z.object({ number: z.string(), fail: z.boolean() }),
  output: z.object({}),
  dependencies: { events: { orderPlaced } },
  handler: async (input, context) => {
    await context.events.orderPlaced.publish({ number: input.number });
    await context.database.orders.insert({ data: { number: input.number } });
    if (input.fail) throw new Error("audit declined");
    return {};
  },
});
`,
    "src/orders/functions/place.function.ts": `import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";
import orderPlaced from "../events/order-placed.event.js";
import audit from "./audit.function.js";

// Publishes and writes its own order, then calls the audit; a failed audit is caught.
export default defineFunction({
  id: "orders.place",
  input: z.object({ number: z.string(), audit: z.string(), fail: z.boolean() }),
  output: z.object({ audited: z.boolean() }),
  dependencies: { events: { orderPlaced }, functions: { audit } },
  handler: async (input, context) => {
    await context.events.orderPlaced.publish({ number: input.number });
    await context.database.orders.insert({ data: { number: input.number } });
    try {
      await context.functions.audit({ number: input.audit, fail: input.fail });
      return { audited: true };
    } catch {
      return { audited: false };
    }
  },
});
`,
    "src/orders/service.ts": `import { defineService } from "relkit/services";
import orderPlaced from "./events/order-placed.event.js";
import place from "./functions/place.function.js";
import audit from "./functions/audit.function.js";

export default defineService({ functions: { place, audit }, events: { orderPlaced } });
`,
    "src/routes/orders/route.ts": `import { defineRoute } from "relkit/routes";
import orders from "../../orders/service.js";

export const POST = defineRoute({ id: "orders.route", target: orders.place });
`,
  };
  for (const [path, source] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), source);
  }
  return root;
}
