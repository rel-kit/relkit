/** Schemas: input is validated before the handler runs and described in the OpenAPI document. */
import { expect, test } from "vitest";
import { call } from "./support.js";

test("invalid input is refused before the handler", async () => {
  const refused = await call("POST", "/greetings", { name: "" });
  expect(refused.status).toBe(422);
  expect(JSON.stringify(refused.body)).toContain("name");
});

test("the OpenAPI document describes the route's input to an authorized caller", async () => {
  const path = "/_relkit/v1/openapi.json";
  expect((await call("GET", path)).status).toBe(401);
  const authorization = `Bearer ${process.env.RELKIT_INTERNAL_ENDPOINT_TOKEN}`;
  const { status, body } = await call("GET", path, undefined, { authorization });
  expect(status).toBe(200);
  expect(JSON.stringify(body.paths["/greetings"].post.requestBody)).toContain('"name"');
});
