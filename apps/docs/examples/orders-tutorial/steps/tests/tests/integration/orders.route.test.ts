/** Verifies order persistence and per-user access through real sign-up cookies on a fresh test database. */
import { expect, test } from "bun:test";
import { createTestApplication, type TestApplication } from "@relkit/testing/better-auth";
import config from "../../relkit.config.js";
const headers = { "content-type": "application/json", origin: "http://127.0.0.1:3000" };
test("orders persist and remain private to their owner", async () => {
  const previous = process.env.BETTER_AUTH_SECRET;
  process.env.BETTER_AUTH_SECRET = "isolated-test-secret-never-use-in-production-12345";
  // Every entity's table is created on a fresh in-memory test database; no migration runs.
  const app = await createTestApplication(config, {
    env: {
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: "http://127.0.0.1:3000",
    },
  });
  try {
    expect((await app.http.get("/orders/order-1")).status).toBe(401);
    const alice = await signUp(app, "Alice", "alice@example.com");
    const bob = await signUp(app, "Bob", "bob@example.com");
    const created = await app.http.post("/orders", {
      headers: { ...headers, ...alice },
      body: JSON.stringify({ orderId: "order-1", sku: "book", quantity: 10 }),
    });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ totalCents: 900 });
    expect(await (await app.http.get("/orders/order-1", { headers: alice })).json()).toMatchObject({
      found: true,
    });
    expect(await (await app.http.get("/orders/order-1", { headers: bob })).json()).toEqual({
      found: false,
    });
    const invalid = await app.http.post("/orders", {
      headers: { ...headers, ...alice },
      body: JSON.stringify({ orderId: "bad", sku: "book", quantity: 0 }),
    });
    expect(invalid.status, await invalid.text()).toBe(422);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = previous;
  }
});

/** Acquires the same native session cookie for each distinct order owner. */
async function signUp(app: TestApplication, name: string, email: string) {
  const response = await app.http.post("/api/auth/sign-up/email", {
    headers,
    body: JSON.stringify({ name, email, password: "local-test-password-123" }),
  });
  expect(response.status).toBe(200);
  return { cookie: response.headers.get("set-cookie")?.split(";", 1)[0] ?? "" };
}
