# ID evidence (phase 1)

Listed on 2026-12-13 by a scratch script (TypeScript 5.9 compiler API over every `define*` call) that
is not kept. "Application" is the sample's repository-relative directory; "owner's linked
application" is the owner's own application, linked to the workspace, summarised by count only.

## 1.5 Explicit `id` of service-level descriptors

Sorted by what the name form would store for it: `<service>.<word>`, the word being the `id`'s last
part in camelCase, the service being the folder.

| Application | Same stored ID under the word | Would change | One word already |
| --- | --- | --- | --- |
| examples/commerce | 9 | 6 | 1 |
| templates/default/v1/agent | 2 | 0 | 0 |
| templates/default/v1/fullstack | 1 | 0 | 0 |
| templates/default/v1/minimal | 1 | 0 | 0 |
| templates/default/v1/tasks | 1 | 2 | 0 |
| tests/core-app | 19 | 8 | 0 |
| compiler fixtures | 19 | 6 | 0 |
| owner's linked application | 14 | 63 | 0 |

**A word would change the stored ID**

| Application | File | Kind | Stored ID | Name |
| --- | --- | --- | --- | --- |
| examples/commerce | `src/services/receipts/errors/receipt-storage-unavailable.error.ts` | error | `receipts.storage-unavailable` | `receipts.storageUnavailable` |
| examples/commerce | `src/services/orders/buckets/agent-workspace.bucket.ts` | bucket | `orders.agent-workspace` | `orders.agentWorkspace` |
| examples/commerce | `src/services/orders/tasks/export-orders.task.ts` | task | `orders.export-orders` | `orders.exportOrders` |
| examples/commerce | `src/services/orders/cache/rate-limits.cache.ts` | cache | `orders.rate-limits` | `orders.rateLimits` |
| examples/commerce | `src/services/orders/errors/order-not-found.error.ts` | error | `orders.not-found` | `orders.notFound` |
| examples/commerce | `src/services/orders/jobs/export-orders.job.ts` | job | `orders.export-orders` | `orders.exportOrders` |
| templates/default/v1/tasks | `src/services/orders/tasks/export-orders.task.ts` | task | `orders.export-orders` | `orders.exportOrders` |
| templates/default/v1/tasks | `src/services/orders/jobs/export-orders.job.ts` | job | `orders.export-orders-job` | `orders.exportOrdersJob` |
| tests/core-app | `src/services/catalog/functions/drop-price.function.ts` | function | `catalog.drop-price` | `catalog.dropPrice` |
| tests/core-app | `src/services/catalog/functions/set-price.function.ts` | function | `catalog.set-price` | `catalog.setPrice` |
| tests/core-app | `src/services/catalog/functions/get-price.function.ts` | function | `catalog.get-price` | `catalog.getPrice` |
| tests/core-app | `src/services/notifications/functions/order-placed.function.ts` | event function | `notifications.order-placed` | `notifications.orderPlaced` |
| tests/core-app | `src/services/reports/functions/get-ticks.function.ts` | function | `reports.get-ticks` | `reports.getTicks` |
| tests/core-app | `src/services/reports/functions/get-report.function.ts` | function | `reports.get-report` | `reports.getReport` |
| tests/core-app | `src/services/reports/jobs/tick.job.ts` | job | `reports.tick-job` | `reports.tickJob` |
| tests/core-app | `src/services/reports/jobs/build-report.job.ts` | job | `reports.build-job` | `reports.buildJob` |
| compiler fixtures | `src/orders/functions/get-order.function.ts` | error | `orders.functions.get-order-function.InvalidError` | `orders.functionsGetOrderFunctionInvalidError` |
| compiler fixtures | `src/orders/functions/order-created-trigger.function.ts` | event function | `orders.created-trigger` | `orders.createdTrigger` |
| compiler fixtures | `src/hello/functions/hello.function.ts` | function | `hello.say-hello` | `hello.sayHello` |
| compiler fixtures | `src/orders/functions/override.function.ts` | function | `orders.get-order` | `orders.getOrder` |
| compiler fixtures | `src/orders/tools/lookup-order.tool.ts` | tool | `orders.lookup-tool` | `orders.lookupTool` |
| compiler fixtures | `src/orders/agents/order-support.agent.ts` | agent | `orders.support-agent` | `orders.supportAgent` |

**One word already (kept as the literal ID in an earlier-form service)**

| Application | File | Kind | Stored ID | Name |
| --- | --- | --- | --- | --- |
| examples/commerce | `src/services/orders/agents/order-deep.agent.ts` | agent | `inventory-specialist` | none: local, see below |

**The word gives the same stored ID**

| Application | File | Kind | Stored ID | Name |
| --- | --- | --- | --- | --- |
| examples/commerce | `src/services/receipts/buckets/receipts.bucket.ts` | bucket | `receipts.objects` | `receipts.objects` |
| examples/commerce | `src/services/announcements/channels/announcements.channel.ts` | channel | `announcements.feed` | `announcements.feed` |
| examples/commerce | `src/services/orders/tasks/cleanup-orders.task.ts` | task | `orders.cleanup` | `orders.cleanup` |
| examples/commerce | `src/services/orders/cache/prices.cache.ts` | cache | `orders.prices` | `orders.prices` |
| examples/commerce | `src/services/orders/emails/order-receipt.email.ts` | email | `orders.receipt` | `orders.receipt` |
| examples/commerce | `src/services/orders/pdfs/invoice.pdf.ts` | pdf | `orders.invoice` | `orders.invoice` |
| examples/commerce | `src/services/orders/jobs/cleanup-orders.job.ts` | job | `orders.cleanup` | `orders.cleanup` |
| examples/commerce | `src/services/orders/channels/order-updates.channel.ts` | channel | `orders.updates` | `orders.updates` |
| examples/commerce | `src/services/assets/buckets/assets.bucket.ts` | bucket | `assets.objects` | `assets.objects` |
| templates/default/v1/agent | `src/services/hello/agents/assistant.agent.ts` | agent | `hello.assistant` | `hello.assistant` |
| templates/default/v1/agent | `src/services/hello/functions/hello.function.ts` | function | `hello.greet` | `hello.greet` |
| templates/default/v1/fullstack | `src/services/hello/agents/assistant.agent.ts` | agent | `hello.assistant` | `hello.assistant` |
| templates/default/v1/minimal | `src/services/hello/functions/hello.function.ts` | function | `hello.greet` | `hello.greet` |
| templates/default/v1/tasks | `src/services/orders/functions/health.function.ts` | function | `orders.health` | `orders.health` |
| tests/core-app | `src/services/assistant/agents/assistant.agent.ts` | agent | `assistant.main` | `assistant.main` |
| tests/core-app | `src/services/greeting/functions/greet.function.ts` | function | `greeting.greet` | `greeting.greet` |
| tests/core-app | `src/services/catalog/cache/prices.cache.ts` | cache | `catalog.prices` | `catalog.prices` |
| tests/core-app | `src/services/announcements/functions/announce.function.ts` | function | `announcements.announce` | `announcements.announce` |
| tests/core-app | `src/services/announcements/channels/feed.channel.ts` | channel | `announcements.feed` | `announcements.feed` |
| tests/core-app | `src/services/documents/buckets/documents.bucket.ts` | bucket | `documents.objects` | `documents.objects` |
| tests/core-app | `src/services/documents/functions/get-document.function.ts` | function | `documents.get` | `documents.get` |
| tests/core-app | `src/services/documents/functions/put-document.function.ts` | function | `documents.put` | `documents.put` |
| tests/core-app | `src/services/documents/functions/delete-document.function.ts` | function | `documents.delete` | `documents.delete` |
| tests/core-app | `src/services/orders/functions/place-order.function.ts` | function | `orders.place` | `orders.place` |
| tests/core-app | `src/services/orders/events/order-placed.event.ts` | event | `orders.placed` | `orders.placed` |
| tests/core-app | `src/services/totals/functions/total.function.ts` | function | `totals.total` | `totals.total` |
| tests/core-app | `src/services/notifications/cache/notifications.cache.ts` | cache | `notifications.seen` | `notifications.seen` |
| tests/core-app | `src/services/notifications/functions/get-notification.function.ts` | function | `notifications.get` | `notifications.get` |
| tests/core-app | `src/services/reports/tasks/build-report.task.ts` | task | `reports.build` | `reports.build` |
| tests/core-app | `src/services/reports/tasks/tick.task.ts` | task | `reports.tick` | `reports.tick` |
| tests/core-app | `src/services/reports/cache/ticks.cache.ts` | cache | `reports.ticks` | `reports.ticks` |
| tests/core-app | `src/services/reports/cache/reports.cache.ts` | cache | `reports.results` | `reports.results` |
| tests/core-app | `src/services/reports/functions/start-report.function.ts` | function | `reports.start` | `reports.start` |
| compiler fixtures | `src/collision/functions/get.function.ts` | function | `collision.get` | `collision.get` |
| compiler fixtures | `src/health/functions/health.function.ts` | function | `health.check` | `health.check` |
| compiler fixtures | `src/archive/buckets/archive.bucket.ts` | bucket | `archive.objects` | `archive.objects` |
| compiler fixtures | `src/duplicate/functions/first.function.ts` | function | `duplicate.function` | `duplicate.function` |
| compiler fixtures | `src/duplicate/functions/second.function.ts` | function | `duplicate.function` | `duplicate.function` |
| compiler fixtures | `src/warning/misc/wrong-directory.function.ts` | function | `warning.directory` | `warning.directory` |
| compiler fixtures | `src/orders/functions/handle-event.function.ts` | function | `orders.handle` | `orders.handle` |
| compiler fixtures | `src/orders/events/order-created.event.ts` | event | `orders.created` | `orders.created` |
| compiler fixtures | `src/services/orders/emails/order-refund.ts` | email | `orders.refund` | `orders.refund` |
| compiler fixtures | `src/services/orders/emails/order-receipt.email.ts` | email | `orders.receipt` | `orders.receipt` |
| compiler fixtures | `src/services/orders/pdfs/invoice.pdf.ts` | pdf | `orders.invoice` | `orders.invoice` |
| compiler fixtures | `src/services/orders/functions/close-order.function.ts` | function | `orders.close` | `orders.close` |
| compiler fixtures | `src/warning/functions/wrong-suffix.ts` | function | `warning.suffix` | `warning.suffix` |
| compiler fixtures | `src/receipts/functions/send-receipt.function.ts` | function | `receipts.send` | `receipts.send` |
| compiler fixtures | `src/orders/cache/prices.cache.ts` | cache | `orders.prices` | `orders.prices` |
| compiler fixtures | `src/orders/functions/authorize.function.ts` | function | `orders.authorize` | `orders.authorize` |
| compiler fixtures | `src/orders/functions/create-order.function.ts` | function | `orders.create` | `orders.create` |
| compiler fixtures | `src/orders/functions/get-order.function.ts` | function | `orders.get` | `orders.get` |
| compiler fixtures | `src/assets/buckets/assets.bucket.ts` | bucket | `assets.objects` | `assets.objects` |


The owner's linked application: 77 explicit IDs, 14 that keep their stored ID under the word and 63
that would change, none one word already. By kind (same / would change): function 9 / 51, event 1 / 2,
event function 0 / 3, error 0 / 4, tool 0 / 2, agent 0 / 1, channel 4 / 0. Most of its functions
declare a kebab-case `id` (`<service>.<verb>-<noun>`), so `relkit migrate` lists 51 function IDs that
change in spelling there.

The one dotless ID is a subagent defined inside `order-deep.agent.ts` and passed to the deep agent; it
is not the file's export, so discovery does not see it as a service-level descriptor. Like
`defineGraphNode` IDs, it is local to its agent, and neither form nor `relkit migrate` touches it.
Phase 2 must keep a non-exported `defineAgent` out of the name rule.

**Services exported by name without member maps** (which would read as the name form): none, in
any of the applications above.

**`defineGraphNode` IDs** (local to their agent; the rule does not touch them):

| Application | File | `defineGraphNode` ID |
| --- | --- | --- |
| examples/commerce | `src/services/orders/agents/order-review.agent.ts` | `load-inventory` |
| examples/commerce | `src/services/orders/agents/order-review.agent.ts` | `assess-risk` |
| examples/commerce | `src/services/orders/agents/order-review.agent.ts` | `retry` |
| examples/commerce | `src/services/orders/agents/order-review.agent.ts` | `review` |
| examples/commerce | `src/services/orders/agents/order-review.agent.ts` | `finish` |
| templates/default/v1/agent | `src/services/hello/agents/review.agent.ts` | `review` |
| templates/default/v1/agent | `src/services/hello/agents/review.agent.ts` | `finish` |
| templates/default/v1/fullstack | `src/services/hello/agents/review.agent.ts` | `review` |
| templates/default/v1/fullstack | `src/services/hello/agents/review.agent.ts` | `finish` |
| tests/core-app | `src/services/assistant/agents/review.agent.ts` | `review` |
| tests/core-app | `src/services/assistant/agents/review.agent.ts` | `finish` |


Schedule IDs are listed under 1.10.

## 1.6 What reads each kind's stored ID

| Kind | Read by, or keyed by its stored ID | File | Durable data or public contract? |
| --- | --- | --- | --- |
| Function | Route IDs: from method and path, not the target | `packages/cli/src/compiler/discovery/source-id-helpers.ts`, `source-path-policy.ts` | No |
| Function | OpenAPI `operationId`: the route trigger's ID (method and path), with `.catch-all` for a catch-all | `packages/relkit/src/openapi/generate-utils.ts` (`operationId = trigger.id`), `generate.ts` | No: operation IDs do **not** follow function IDs |
| Function | Browser client path: the target function ID with each segment camel-cased | `packages/relkit/src/contracts/client-api.ts` | Public contract, but `orders.create-order` and `orders.createOrder` give the same path |
| Function | Default ID of the tool `asTool()` makes: `<function ID>.tool` | `packages/relkit/src/functions/function-descriptor-methods.ts` | Yes, through the tool: recorded tool calls and MCP tool names are keyed by the tool ID |
| Function | Default ID of the graph node `asGraphNode()` makes: the function ID | `packages/relkit/src/functions/function-graph-node.ts` | Yes, through the node: graph checkpoints store node names |
| Function | Concurrency admission | `packages/relkit/src/engine/concurrency.service.ts` | No: in process |
| Function | Traces and logs (`functionId` attributes) | `packages/relkit/src/engine/invoke-tracing.ts`, `invoke-runtime-tracing.ts` | No: observability; history before and after a migration shows two IDs |
| Function | Inspector history (local DuckDB) and graph | `packages/inspector`, `apps/inspector/app/graph` | No: local development history |
| Function | `access` rules | on the descriptor itself, not keyed by ID | No |
| Function | Rate-limit counters | `packages/relkit/src/runtime-hono/rate-limit-store.ts` (`relkit:rate-limit:<routeId>:`) | Keyed by route ID, not function ID |
| Constants, prompt | Registry and context reads by ID | `packages/cli/src/compiler/context-registry.ts` | No |
| Email | Local outbox records and idempotency lookup (`email` + key) | `packages/relkit/src/providers-local/emails/outbox.ts` | Development state only (`.relkit/state/emails`); a provider's idempotency key is the developer's own |
| Email | `TemplateProps<"id">`, error texts, telemetry | `packages/relkit/src/emails/client.ts`, `client-message.ts` | No: types are rewritten by the migration |
| PDF | Render errors and telemetry | `packages/relkit/src/pdfs/client-render.ts` | No |
| Task, job | Runs, schedules, durable routing, run records | `packages/relkit/src/jobs/*` (TJ-044/045) | Yes (second row) |
| Event, event function | Topic and subscription routing, publication edges | `packages/relkit/src/events/client-publish.ts`, `providers-local/events` | Yes (second row) |
| Cache | Stored entries are keyed by owner and cache ID | `packages/relkit/src/cache/client-runtime.ts`, `providers-local/cache/cache.types.ts` | Yes (second row) |
| Bucket | Objects under the bucket's identity | `packages/relkit/src/buckets/client-runtime.ts` | Yes (second row) |
| Channel | Subscription channel names and frames | `packages/relkit/src/realtime/provider-encoding.ts` | Yes (second row) |
| Error | Public error code | `packages/relkit/src/functions/define-error.ts` | Yes (second row) |
| Agent | Thread and state records | `packages/relkit/src/providers-local/agent-state/state.schemas.ts` | Yes (second row) |
| Tool | Recorded tool calls, approvals, MCP tool names | `packages/relkit/src/agents/approval*.ts`, `packages/relkit/src/runtime-hono/mcp.ts` | Yes (second row) |

**Applying D1's rule.** No kind of the first row (function, constants, prompt, email, PDF) has data
or a public contract keyed by its own stored ID, so no kind moves to the second row. Two IDs are
derived from a function's ID and belong to second-row kinds: the tool of `asTool()` and the graph node
of `asGraphNode()`, each when no `id` is given. A migration that changes a function's stored ID must
write the old derived ID explicitly on the tool (`id: "orders.lookup-order.tool"`) or the node
(`asGraphNode({ id: "orders.lookup-order" })`), so the tool and the node keep theirs. Commerce's two
tools already declare an `id`.

## 1.10 Invented keys

Entry keys of `database`, `cache`, `storage` and `providers`, channel event keys and schedule IDs:

| Application | File | What | Key | camelCase |
| --- | --- | --- | --- | --- |
| examples/commerce | `relkit.config.ts` | database entry key | `default` | yes |
| examples/commerce | `relkit.config.ts` | cache entry key | `requests` | yes |
| examples/commerce | `relkit.config.ts` | cache entry key | `timeline` | yes |
| examples/commerce | `relkit.config.ts` | cache entry key | `default` | yes |
| examples/commerce | `relkit.config.ts` | cache entry key | `agents` | yes |
| examples/commerce | `relkit.config.ts` | storage entry key | `assets` | yes |
| examples/commerce | `relkit.config.ts` | storage entry key | `receipts` | yes |
| examples/commerce | `relkit.config.ts` | providers entry key | `default` | yes |
| examples/commerce | `relkit.config.ts` | providers entry key | `email` | yes |
| examples/commerce | `src/services/announcements/channels/announcements.channel.ts` | channel event key | `posted` | yes |
| examples/commerce | `src/services/orders/jobs/cleanup-orders.job.ts` | schedule ID | `dailyCleanup` | yes |
| examples/commerce | `src/services/orders/channels/order-updates.channel.ts` | channel event key | `status.changed` | **no** |
| templates/default/v1/agent | `relkit.config.ts` | cache entry key | `default` | yes |
| templates/default/v1/fullstack | `relkit.config.ts` | cache entry key | `default` | yes |
| templates/default/v1/tasks | `relkit.config.ts` | database entry key | `default` | yes |
| tests/core-app | `relkit.config.ts` | database entry key | `default` | yes |
| tests/core-app | `relkit.config.ts` | database entry key | `auth` | yes |
| tests/core-app | `relkit.config.ts` | cache entry key | `default` | yes |
| tests/core-app | `relkit.config.ts` | storage entry key | `default` | yes |
| tests/core-app | `src/services/announcements/channels/feed.channel.ts` | channel event key | `posted` | yes |
| tests/core-app | `src/services/reports/jobs/tick.job.ts` | schedule ID | `everySecond` | yes |
| compiler fixtures | `relkit.config.ts` | storage entry key | `default` | yes |
| compiler fixtures | `relkit.config.ts` | cache entry key | `default` | yes |
| compiler fixtures | `relkit.config.ts` | storage entry key | `default` | yes |
| owner's linked application | `src/services/trips/channels/trip-updates.channel.ts` | channel event key | `changed` | yes |
| owner's linked application | `src/services/trips/channels/trip-updates.channel.ts` | channel event key | `location` | yes |
| owner's linked application | `src/services/trips/channels/trip-dispatch.channel.ts` | channel event key | `changed` | yes |
| owner's linked application | `src/services/trips/channels/trip-dispatch.channel.ts` | channel event key | `location` | yes |
| owner's linked application | `src/services/messaging/channels/inbox.channel.ts` | channel event key | `message` | yes |
| owner's linked application | `src/services/messaging/channels/inbox.channel.ts` | channel event key | `thread` | yes |
| owner's linked application | `src/services/notifications/channels/notification-inbox.channel.ts` | channel event key | `created` | yes |

The owner's linked application declares its entries outside a literal `defineApp` object, so the
script found its channel keys only (all camelCase). The one key that is not camelCase is commerce's
channel event key `status.changed`.

**What is keyed by, or carries, a channel event key:**

| Reader | File |
| --- | --- |
| The generated client registry and the client contract (event names and payload types per channel) | `packages/cli/src/client-generator/generate-registry.ts`, `generate-registry-types.ts`, `generate-public-manifest.ts` |
| The handler context's typed `trigger(params, event, payload)` | `packages/relkit/src/realtime/channel-client.types.ts`, `channel-operations.ts` |
| The frames a subscribed browser receives (the event name is in each frame) | `packages/relkit/src/realtime/provider-encoding.ts`, `dispatch.types.ts` |
| Replay to a reconnecting subscriber | `packages/relkit/src/realtime/provider-dispatcher.ts`, `provider.types.ts` |
| The Inspector's realtime views | `packages/relkit/src/runtime-hono/realtime-observation.ts`, `apps/inspector/app` |

So the migration keeps a channel event key and renames it only with `--accept-identity-change`
(design D25): a connected browser built against `status.changed` would not hear `statusChanged`.
