/** Keeps the starter's Hello HTTP coverage after the application adds its database service. */
import { afterAll, expect, test } from "bun:test";
import { createTestApplication } from "@relkit/testing";
import config from "../../relkit.config.js";

// The database service opens on a fresh in-memory test database with every entity's table.
const testApp = await createTestApplication(config, { resourceProviders: "fake" });

test("GET /hello", async () => {
  const response = await testApp.http.get("/hello?name=Mustafa");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ message: "Hello, Mustafa!" });
});

afterAll(() => testApp.close());
