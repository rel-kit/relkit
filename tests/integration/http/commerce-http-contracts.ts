/** Verifies docs endpoints, generated contracts and invocation attribution after grouped moves. */
import { expect } from "bun:test";
import { Effect } from "effect";
import { API_REFERENCE_PATH, OPENAPI_PATH } from "relkit/runtime-hono";
import { generateClient } from "../../../packages/cli/src/client-generator/index.ts";
import { generateOpenApiJson } from "relkit/openapi";
import type { CommerceHttpFixture } from "./commerce-http.types.ts";
/**
 * Checks native OpenAPI/Scalar responses and exact generated public contracts.
 * @param fixture - Compiler, route client and invocation observations.
 * @returns Completion with unchanged public contracts.
 */
export const verifyCommerceContracts = Effect.fn("test.commerce.http.contracts")(function* ({
  client,
  compiled,
  graph,
  invocations,
}: CommerceHttpFixture) {
  const openapi = yield* Effect.tryPromise(() => client.get(OPENAPI_PATH));
  expect(openapi.status).toBe(200);
  expect(yield* Effect.tryPromise(() => openapi.json())).toMatchObject({
    openapi: "3.1.0",
    paths: { "/uploads": {}, "/docs": {}, "/docs/{parts}": {} },
  });
  const scalar = yield* Effect.tryPromise(() => client.get(API_REFERENCE_PATH));
  expect(scalar.status).toBe(200);
  expect((yield* Effect.tryPromise(() => scalar.text())).toLowerCase()).toContain("scalar");
  // Commerce keeps the dotted IDs and the job name its data is keyed by; only those warn.
  const kept = new Set(["RELKIT_ID_FORMAT", "RELKIT_CONVENTION_NAME"]);
  expect(compiled.diagnostics.filter(({ code }) => !kept.has(code))).toEqual([]);
  expect(generateOpenApiJson(graph)).toBe(compiled.normalization.outputs.openapi);
  expect(generateClient(graph)).toBe(compiled.normalization.outputs.client);
  expect(invocations.every(({ source }) => source === "http")).toBe(true);
  expect(invocations.map(({ functionId }) => functionId)).toEqual(
    expect.arrayContaining([
      "orders.createOrder",
      "orders.getOrder",
      "orders.searchOrders",
      "orders.updateOrder",
      "orders.deleteOrder",
      "navigation.browsePath",
      "assets.uploadAssets",
    ]),
  );
});
