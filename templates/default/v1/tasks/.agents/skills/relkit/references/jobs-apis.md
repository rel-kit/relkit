# Tasks and jobs

Use a task for work that must outlive its initiating request; a function remains a request- or event-scoped operation.

## `defineTask`

```ts
import { defineTask } from "relkit/tasks";
import { z } from "zod";

export default defineTask({
  id: "orders.export-orders",
  version: "1",
  execution: "durable",
  input: z.object({ orderIds: z.array(z.string()) }),
  output: z.object({ exported: z.number().int().nonnegative() }),
  progress: z.object({ completed: z.number().int().nonnegative() }),
  handler: async ({ orderIds }, context) => {
    await context.progress.emit({ completed: orderIds.length });
    return { exported: orderIds.length };
  },
});
```

## `defineJob`

Bind the task to a public job name and an explicit client policy in `src/services/orders/jobs/export-orders.job.ts`:

```ts
import { defineJob } from "relkit/jobs";
import exportOrders from "@app/services/orders/tasks/export-orders.task.js";

export default defineJob({
  id: "orders.export-orders-job",
  name: "exportOrders",
  task: exportOrders,
  client: {
    public: true,
    operations: ["trigger", "get", "list", "watch"],
    fields: ["status", "progress", "output"],
  },
});
```

Expose the task and job through the owning service's `tasks` and `jobs` maps. Keep the task ID and version stable; change the version for an intentional incompatible task contract. Make side effects idempotent because work may retry or resume.

Jobs and schedules run on a Postgres `database` entry, or on a job service in `providers`:

```ts
import { defineApp } from "relkit/config";
import { postgres } from "@relkit/postgres";
import env from "@app/platform/env.js";

export default defineApp({
  env,
  database: { default: postgres() }, // DATABASE_URL; runs jobs, schedules and durable events
});
```

`bun run relkit add jobs --provider postgres` adds that entry and its package. A job service such as `providers: { inngest: inngest() }` from `@relkit/inngest` (Labs, reads `INNGEST_BASE_URL`) or `trigger()` from `@relkit/trigger` (Labs, reads `TRIGGER_API_URL`) takes every job and schedule that names no `connection`, before the database; nothing starts it for you, and it must reach the app. A job picks an entry with `connection`, such as `connection: "default"` to stay on Postgres beside a job service. The entry key is where runs are stored: renaming it hides earlier runs. Without either entry, `relkit check` fails with `RELKIT_APP_STORE_REQUIRED`. Run `bun run relkit jobs capabilities` to inspect the provider's actual guarantees. `relkit add task` and `relkit add job --target <task-id>` scaffold the pair without running a worker or starting a service.

A trigger admits work and returns a run handle, not the task's output. Keep its `runId` and `operationId`, then read or watch the run; a typed client alone does not authorize a caller. A raw HTTP trigger can return the accepted handle with status `202`. Before exercising a job in development, run `bun run relkit docker`, then `docker compose up -d`, which starts Postgres and writes `DATABASE_URL` to `.env.local`; `bun run dev` then runs the worker in the server process. Tests need no Postgres: `@relkit/testing` replaces the provider with a fake.
