---
"create-relkit": minor
"@relkit/cli": minor
---

The starters use the name form and set `check: { deprecated: "error" }`, so a new project fails `relkit check` on an earlier form. Stored IDs that changed: in `tasks`, the task `orders.export-orders` and its job `orders.export-orders-job` are both `orders.exportOrders` (the job file is now the task's `job` option); in `api`, the functions `orders.create-order` and `orders.price-order` are `orders.createOrder` and `orders.priceOrder`. `minimal`, `agent` and `fullstack` keep their IDs. `relkit add` writes the name form too: tools `defineTool({ target })`, agents list tool names, jobs and event functions name their task and event, functions name their error and event and fail with `context.fail`, routes are `defineRoutes` maps that name their function, auth variables use `envVar`, and entry keys such as `default` are unquoted.
