/** Calls greet in the package's own project, with the dev props and the hook's default. */
import { afterAll, expect, test } from "bun:test";
import { createTestApplication } from "@relkit/testing";
import config from "../../relkit.config.js";

const testApp = await createTestApplication(config, { fakes: "all" });

test("GET /hello/greet reads the dev props and runs the hook's default", async () => {
  const response = await testApp.http.request("/hello/greet?name=Ada");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ message: "Hello, Ada, from dev!" });
});

afterAll(() => testApp.close());
