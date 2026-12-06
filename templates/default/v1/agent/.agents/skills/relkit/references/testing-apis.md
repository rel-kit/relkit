# Testing a RelKit application

Generated projects use Bun's test runner and `@relkit/testing`. Start with the existing `tests/unit` and `tests/integration` examples, then test the boundary that owns the behavior. Keep external providers and test state explicit; `RELKIT_ENV=test` alone does not select fakes.

## Direct function tests

`invokeFunction` runs a function descriptor through RelKit's input/output validation and handler path without an HTTP server. Import a service's public function through its `service.ts` when testing the public member:

```ts
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import orders from "@app/services/orders/service.js";

test("createOrder calculates its total", async () => {
  await expect(
    invokeFunction(orders.createOrder, { orderId: "order-1", sku: "book", quantity: 3 }),
  ).resolves.toEqual({ orderId: "order-1", sku: "book", totalCents: 300 });
});
```

Pass explicit `env`, `context`, `clients`, or other `InvokeFunctionOptions` when the function needs them. Test invalid input and declared errors as well as success. Direct invocation does not test route mapping or middleware.

For several invocations that share a deterministic clock or provider state, use `createTestRuntime({ app, env, providers, startTimeMs })` and `runtime.invoke(target, input)`. `runtime.clock.advance(ms)` controls its test clock. Always `await runtime.close()` in `finally` or `afterAll`.

## Application and HTTP tests

`createTestApplication` discovers the generated project's routes and services. Pass its existing `relkit.config.ts`; `resourceProviders: "fake"` explicitly replaces the cache, bucket, job, event, realtime and agent-state providers the graph needs with in-process fakes, and each database service opens on a test database, so the test needs no Postgres, Redis or S3 and no store variables:

```ts
import { afterAll, expect, test } from "bun:test";
import { createTestApplication } from "@relkit/testing";
import config from "../../relkit.config.js";

const app = await createTestApplication(config, { resourceProviders: "fake" });
afterAll(() => app.close());

test("POST /orders maps and validates input", async () => {
  const response = await app.http.request("/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ orderId: "order-1", sku: "book", quantity: 3 }),
  });
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ orderId: "order-1", sku: "book", totalCents: 300 });
});
```

Use `app.http.request`, `get`, or other client methods to assert status, body, and headers. Add requests for invalid input, anonymous callers, and unauthorized resource access where relevant. The harness has `runtime`, `clock`, `fakes`, and `observability` for controlled state and inspection. Options include `env`, `environment`, `bindingValues`, `providers`, and `projectRoot`; use explicit values for test-only configuration. This in-process HTTP boundary does not prove the full production middleware, cookie/origin policy, OpenAPI, or network transport. Verify those against a running backend when relevant.

## Provider and feature tests

- `createTestCacheFake`, `createTestBucketFake`, and `createTestEventFake` provide owned, inspectable test dependencies. `createTestFakes` groups native clients. Close any separately created fake after use. Replace every provider the graph needs, not only the one under direct assertion.
- `createTestHttpClient` exercises a standalone in-memory HTTP application. Use `createTestApplication` when route discovery and service wiring matter. `createTestRealtimeProvider` and `createTestAgentStateProvider` supply local stateful provider replacements.
- Import `createTestModel`, `createTestAgent`, and `assertAgentTrace` from `@relkit/langchain/testing` for deterministic native agent execution. Use scripted responses and inspect tool calls or traces instead of live model calls or sleeps.
- For jobs, assert behavior beyond the descriptor shape: input/output, accepted run handle, progress, retry or cancellation policy, and idempotency where applicable. Use the test job adapter or fake appropriate to the contract.
- `createTestApplication` opens each `relkit/database` service on a fresh test database of its entry's kind, with every table of its entities: in-memory SQLite for `sqlite()`, an embedded Postgres for `postgres()`. Nothing needs to run, and no migration is applied. For one service alone, `createTestDatabase(service, { kind: "postgres" })` from `@relkit/testing` returns `context` (its repositories) and `close()`; `kind` defaults to `"sqlite"`. Import `createTestApplication` from `@relkit/testing/better-auth` for auth. Supply the native auth process environment the provider needs, and close the app after the test. Test public and protected requests with real cookies and separate users. A direct function mock does not verify transactions, sessions, or route protection; `relkit db migrate status --check` verifies the migrations against the entities.
- For realtime, streaming, and observability, test the exposed route or channel contract and recorded events/spans as applicable. Use a running backend for actual transport, connection, and browser behavior.

## Run the generated project checks

```sh
bun test tests/unit/hello.function.test.ts
bun run test:unit
bun run test:integration
bun run test
bun run check
bun run typecheck
bun run build
```

Run only scripts present in the generated `package.json`; the task template may have a different test layout. Unit and application tests run without `docker compose up`; keep tests against real Postgres, Redis, S3 or a job service as explicit integration gates that start those services first. The installed `@relkit/testing` declarations and the project's existing tests are the source for exact helper options.
