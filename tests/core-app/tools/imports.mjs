// Run by `bun` and by `node` directly: the typed client and the testing package load and work as an
// application's own code on that runtime, with no test runner or loader in between.
import { strict as assert } from "node:assert";
import { createServer } from "node:http";
import { createClient } from "@relkit/client";
import { createServerClient } from "@relkit/client/server";
import { createTestRuntime, invokeFunction } from "@relkit/testing";
import { defineFunction } from "relkit/functions";
import { z } from "zod";

for (const entry of [
  "@relkit/client/jobs",
  "@relkit/client/react",
  "@relkit/client/tanstack-query",
  "@relkit/client/server/tanstack-query",
  "@relkit/testing/fakes",
  "@relkit/testing/drizzle",
  "@relkit/testing/better-auth",
])
  assert.ok(Object.keys(await import(entry)).length > 0, `${entry} has exports`);

const double = defineFunction({
  id: "tools.double",
  input: z.object({ value: z.number() }),
  output: z.object({ value: z.number() }),
  handler: async ({ value }) => ({ value: value * 2 }),
});
assert.deepEqual(await invokeFunction(double, { value: 21 }), { value: 42 });

const runtime = createTestRuntime({ startTimeMs: 0 });
const bucket = runtime.fakes.createBucket("tools");
await bucket.provider.put("key", new Uint8Array([1, 2]));
assert.deepEqual([...(await bucket.provider.get("key"))], [1, 2]);
await runtime.close();

const requests = [];
const server = createServer((request, response) => {
  requests.push(request.url);
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify({ json: { ok: true } }));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
for (const create of [createClient, createServerClient])
  assert.deepEqual(await create({ baseUrl })["relkit.agent.load"]({}), { ok: true });
assert.equal(requests.length, 2);
await new Promise((resolve) => server.close(resolve));
console.log(
  `Client and testing packages passed on ${process.versions.bun ? "bun" : "node"} ${process.versions.bun ?? process.versions.node}`,
);
