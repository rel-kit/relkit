/**
 * A built application whose `relkit/database` service, durable events and jobs share one Postgres
 * `database` entry: a function that publishes, triggers a job and writes a row, once per invocation
 * and once with `transaction: "per-call"`.
 */
import { mkdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { copyProject } from "../container/lifecycle.fixture.ts";

const repository = join(import.meta.dir, "../..");

/** The orders function in one transaction mode. */
function placeFunction(id: string, mode: "invocation" | "per-call"): string {
  return `import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";
import orderPlaced from "../events/order-placed.event.js";
import exportOrders from "../jobs/export.job.js";

// Publishes and triggers before its first write; with number unset it writes nothing else.
export default defineFunction({
  id: "${id}",
  transaction: "${mode}",
  input: z.object({ number: z.string().optional(), fail: z.boolean() }),
  output: z.object({ runId: z.string(), instanceId: z.string() }),
  dependencies: { events: { orderPlaced } },
  handler: async (input, context) => {
    const published = await context.events.orderPlaced.publish({ number: input.number ?? "none" });
    const run = await exportOrders.trigger({});
    if (input.number !== undefined) await context.database.orders.insert({ data: { number: input.number } });
    if (input.fail) throw new Error("declined");
    return { runId: run.runId, instanceId: String(published.instanceId) };
  },
});
`;
}

/**
 * Copies the minimal application and adds the store and orders services on a Postgres entry.
 * @returns The project root, owned by the lifecycle fixture's `roots`.
 */
export async function sameEntryProject(): Promise<string> {
  const root = await copyProject();
  await symlink(
    join(repository, "integrations/packages/postgres"),
    join(root, "node_modules/@relkit/postgres"),
  );
  const files: Record<string, string> = {
    "relkit.config.ts": `import { defineApp, defineEnv } from "relkit";
import { postgres } from "@relkit/postgres";

export default defineApp({ id: "same-entry-app", env: defineEnv({}), database: { default: postgres() } });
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
    "src/orders/functions/record-order.function.ts": `import { defineEventFunction } from "relkit/events";

export default defineEventFunction({
  id: "orders.record",
  event: "orders.placed",
  delivery: "durable",
  handler: async () => {},
});
`,
    "src/orders/tasks/export.task.ts": `import { defineTask } from "relkit/tasks";
import { s as z } from "relkit/schema";

export default defineTask({ id: "orders.export", version: "1", input: z.object({}), output: z.object({}), handler: async () => ({}) });
`,
    "src/orders/jobs/export.job.ts": `import { defineJob } from "relkit/jobs";
import exportTask from "../tasks/export.task.js";

export default defineJob({ name: "exportOrders", id: "orders.export", task: exportTask });
`,
    "src/orders/functions/place.function.ts": placeFunction("orders.place", "invocation"),
    "src/orders/functions/place-per-call.function.ts": placeFunction(
      "orders.place-per-call",
      "per-call",
    ),
    "src/orders/service.ts": `import { defineService } from "relkit/services";
import orderPlaced from "./events/order-placed.event.js";
import place from "./functions/place.function.js";
import placePerCall from "./functions/place-per-call.function.js";

export default defineService({ functions: { place, placePerCall }, events: { orderPlaced } });
`,
    "src/routes/orders/route.ts": `import { defineRoute } from "relkit/routes";
import orders from "../../orders/service.js";

export const POST = defineRoute({ id: "orders.route", target: orders.place });
`,
    "src/routes/orders/per-call/route.ts": `import { defineRoute } from "relkit/routes";
import orders from "../../../orders/service.js";

export const POST = defineRoute({ id: "orders.per-call-route", target: orders.placePerCall });
`,
  };
  for (const [path, source] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), source);
  }
  return root;
}
