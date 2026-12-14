/** Checks the Orders endpoint in process, or against a running server when RELKIT_TEST_SERVER_URL is set. */
import { afterAll, expect, test } from "bun:test";
import { resolve } from "node:path";
import { createTestApplication, type TestProblemResponse } from "@relkit/testing";
import config from "../../relkit.config.js";

// #region fakes
const testApp = await createTestApplication(config, {
  projectRoot: resolve(import.meta.dir, "../.."),
  fakes: "all",
});
// #endregion fakes

afterAll(() => testApp.close());

type OrderInput = { orderId: string; sku: string; quantity: number };
type Order = { orderId: string; sku: string; totalCents: number };

test("POST /orders creates a priced order", async () => {
  const response = await testApp.http.post<Order, OrderInput>("/orders", {
    json: { orderId: "order-1", sku: "book", quantity: 3 },
  });
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ orderId: "order-1", sku: "book", totalCents: 300 });
});

test("POST /orders rejects a quantity of zero", async () => {
  const response: TestProblemResponse = await testApp.http.post("/orders", {
    json: { orderId: "order-2", sku: "book", quantity: 0 },
  });
  expect(response.status).toBe(422);
  expect(response.headers.get("content-type")).toContain("application/problem+json");
});
