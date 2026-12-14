# my-app

A small RelKit task and job project. Its jobs and schedules run on Postgres, so it
needs no account: `compose.yaml` runs Postgres in Docker, and `.env.local` holds its
`DATABASE_URL`. The tests use fakes and need no service.

```sh
bun install
bun run check
docker compose up -d
bun run dev
```

In a second terminal, trigger the generated Orders task and inspect its run:

```sh
bun run jobs:trigger
bun run relkit jobs runs get --run-id <runId>
```

Use the `runId` from the trigger command. Other project checks are:

```sh
bun run test
bun run build
```

The example task is `orders.exportOrders`; its fake export writes no external data.
Its `job` option makes it the public job `exportOrders`. Its boundary, task and
function live in `src/services/orders/`; routes remain
in `src/routes/`, and shared configuration lives in Platform. Public descriptors
remain ordinary TypeScript. To run jobs on a job service instead, add one with
`relkit add`. Additions preserve an existing flat application's root;
`relkit migrate layout` previews an optional coordinated move.

## Next steps

- [Create and run an API](https://relkit.dev/docs/learn/create-an-app) starts the Orders tutorial.
- [Export orders in the background](https://relkit.dev/guides/jobs/export-orders-in-the-background) covers this project's main capability.
