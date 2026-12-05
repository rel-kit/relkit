/**
 * Entity schemas where RelKit reads a function's schemas: as `input` and `output` of a function,
 * in request inference (`?page=3` and a numeric field become numbers), and as an `asTool` tool's
 * schema, each through the same `getJsonSchema` projection the OpenAPI document uses.
 */
import { Effect } from "effect";
import { expect, test } from "vitest";
import { defineFunction } from "../../src/functions/define-function.js";
import { asToolEffect } from "../../src/functions/function-descriptor-methods.js";
import { decodeInferredInput } from "../../src/runtime-hono/request-inference.js";
import { getJsonSchema, s } from "../../src/schema/index.js";
import { User } from "./fixtures.js";

const listInput = User.schema.row
  .pick("id", "active")
  .partial()
  .extend({ page: s.number(), perPage: s.number().optional() });

test("request inference turns ?page=3 and an entity's numeric field into numbers", () => {
  const decoded = decodeInferredInput(
    { page: "3", id: "7", active: "true" },
    {},
    { input: listInput },
  );
  expect(decoded).toEqual({ page: 3, id: 7, active: true });
  expect((listInput as { parse(value: object): object }).parse(decoded as object)).toEqual({
    page: 3,
    id: 7,
    active: true,
  });
});

test("entity schemas serve as a function's input and output and as a tool schema", async () => {
  const create = defineFunction({
    id: "users.create",
    input: User.schema.insert.pick("email", "createdAt"),
    output: User.schema.row.pick("id", "email", "createdAt"),
    handler: ({ email, createdAt }) => ({ id: 1, email, createdAt: createdAt ?? new Date(0) }),
    tool: { description: "Create a user", sideEffect: "write", approval: "never" },
  });
  const parsed = (create.input as { parse(value: object): { createdAt?: Date } }).parse({
    email: "a@x",
    createdAt: "2026-12-05T10:00:00Z",
  });
  expect(parsed.createdAt).toBeInstanceOf(Date);
  // A tool's schema is its function's input schema, projected by the same getJsonSchema.
  const tool = await Effect.runPromise(asToolEffect(create, create, create.tool));
  expect(tool.id).toBe("users.create.tool");
  const schema = getJsonSchema(create.input as never);
  expect(schema.ok && schema.schema).toMatchObject({
    properties: { email: { type: "string" }, createdAt: { type: "string", format: "date-time" } },
    required: ["email"],
  });
  const output = getJsonSchema(create.output as never);
  expect(output.ok && output.schema).toMatchObject({ properties: { id: { type: "integer" } } });
});
