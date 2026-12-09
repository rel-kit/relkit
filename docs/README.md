# RelKit specifications and records

This folder holds technical specifications, decisions, records and evidence. It is not user
documentation: guides for people building with RelKit live on the
[documentation site](https://relkit.dev), whose source is `apps/docs`.

The current application model groups domain boundaries under `src/services/<name>/service.ts`.
Existing flat `src/<name>/service.ts` apps remain supported. Revision 3 records the original
POC baseline and is retained as historical design evidence.

## Start here

1. Read the [Orders tutorial](https://relkit.dev/docs/learn/create-an-app) for the current
   generated application layout and local workflow.
2. Read `architecture.md` for current contributor guidance.
3. Use `apps/docs/content/docs/build/services/naming-and-discovery.mdx` for source placement and repairing
   unsupported layer-first roots. Valid flat apps can optionally use
   `apps/docs/content/guides/upgrade/grouped-services.mdx` for preview/write/guarded rollback.
4. Consult `relkit-typescript-poc-technical-spec-v3.md` and its review gates only for the historical POC baseline.

## Final architecture at a glance

```text
plain TypeScript descriptors
          ↓
compiler
          ↓
canonical graph + runtime manifest
          ↓
planner and materializers
          ↓
internal Effect function engine
          ↓
Hono / jobs / events / buckets / cache / tools / agents
          ↓
request logs, traces, Next.js inspector
          ↓
one container image (`relkit docker`)
```

## Public developer experience

```ts
export const hello = defineFunction({
  id: "hello",
  input: z.object({ name: z.string() }),
  output: z.object({ message: z.string() }),
  handler: async ({ name }, context) => {
    context.log.info("hello", { name });
    return { message: `Hello, ${name}!` };
  },
});
```

No application Effect imports are required.

## Event model

```ts
export const orderCreated = defineEvent({ id: "orders.created", input: orderSchema });

export default defineEventFunction({
  id: "receipts.on-order-created",
  event: "orders.created",
  delivery: "durable",
  handler: async (input, context) => {
    await sendReceipt.invoke(input);
  },
});
```

The authored event-only function receives independent deliveries through a generated exact-event trigger.
Publishers declare `publishes: ["orders.created"]` and use `context.events["orders.created"].publish(input)`.

## New project

```bash
bunx create-relkit@latest my-app
cd my-app
bun run dev
```

## Deployment

```bash
bun x relkit docker
docker build -t my-app .
```

`relkit docker` writes the `Dockerfile` once; the image runs on any host that keeps a Linux
container running. See [Deploy with Docker](https://relkit.dev/docs/modules/deployment/docker).
