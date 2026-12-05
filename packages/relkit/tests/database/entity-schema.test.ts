/**
 * `Entity.schema` at run time: each payload validates, converts to JSON Schema through
 * `getJsonSchema`, and composes with `pick`, `omit`, `partial`, `extend` (Zod, Valibot and ArkType
 * fields) and `with`; a datetime takes an ISO 8601 string on input and gives a `Date`; `update`
 * rejects the primary key; `page` is a schema and a function of a row schema.
 */
import { type } from "arktype";
import * as v from "valibot";
import { z } from "zod";
import { expect, test } from "vitest";
import { getJsonSchema } from "../../src/schema/index.js";
import { Membership, User } from "./fixtures.js";

const json = (schema: Parameters<typeof getJsonSchema>[0]) => {
  const result = getJsonSchema(schema, { direction: "input" } as never);
  if (!result.ok) throw new Error(result.reason);
  return result.schema as Record<string, unknown>;
};
const parse = <T>(schema: object, value: T) =>
  (schema as { parse(value: T): unknown }).parse(value);

test("insert makes defaults optional and turns an ISO string into a Date", () => {
  const parsed = parse(User.schema.insert, {
    email: "a@x",
    createdAt: "2026-12-05T10:00:00.000Z",
  }) as { createdAt: Date };
  expect(parsed.createdAt).toBeInstanceOf(Date);
  expect(json(User.schema.insert)).toMatchObject({
    type: "object",
    required: ["email"],
    properties: { email: { type: "string" }, createdAt: { type: "string", format: "date-time" } },
  });
  expect(() => parse(User.schema.insert, {})).toThrow();
  expect(() =>
    parse(User.schema.row, {
      id: 1,
      email: "a@x",
      active: true,
      status: null,
      createdAt: "2026-12-05T10:00:00Z",
      updatedAt: new Date(),
    }),
  ).toThrow();
});

test("update leaves every field optional and rejects the primary key", () => {
  expect(parse(User.schema.update, {})).toEqual({});
  const rejected = User.schema.update["~standard"].validate({ id: 2 }) as {
    issues?: readonly { message: string }[];
  };
  expect(rejected.issues?.map((issue) => issue.message)).toEqual([
    "The primary key cannot be updated",
  ]);
  expect(json(User.schema.update).required ?? []).toEqual([]);
});

test("pick, omit, partial and extend with Zod, Valibot and ArkType fields", () => {
  const input = User.schema.insert
    .pick("email")
    .extend({
      organizationId: z.string().min(1),
      note: v.optional(v.string()),
      score: type("number"),
    });
  expect(parse(input, { email: "a@x", organizationId: "org", score: 1 })).toEqual({
    email: "a@x",
    organizationId: "org",
    score: 1,
  });
  expect(() => parse(input, { email: "a@x", organizationId: "", score: 1 })).toThrow();
  expect(json(input)).toMatchObject({
    properties: { email: {}, organizationId: { type: "string" }, score: { type: "number" } },
  });
  expect(
    Object.keys(
      (json(User.schema.row.omit("createdAt", "updatedAt")) as { properties: object }).properties,
    ).sort(),
  ).toEqual(["active", "email", "id", "status"]);
  expect(parse(User.schema.row.pick("id", "email").partial(), {})).toEqual({});
  expect(json(User.schema.id)).toMatchObject({
    required: ["id"],
    properties: { id: { type: "integer" } },
  });
});

test("with adds populated relations and page is a schema and a function", () => {
  const withMemberships = User.schema.row.with("memberships");
  const now = new Date();
  const user = { id: 1, email: "a@x", active: true, status: null, createdAt: now, updatedAt: now };
  const membership = { id: 1, organizationId: "o", role: "member", user: 1 };
  expect(parse(withMemberships, { ...user, memberships: [membership] })).toMatchObject({
    memberships: [membership],
  });
  expect(json(Membership.schema.row.with("user"))).toMatchObject({
    properties: { user: { type: "object" } },
  });
  const page = { rows: [user], total: 1, page: 1, perPage: 20, lastPage: 1, nextPage: null };
  expect(parse(User.schema.page, page)).toMatchObject({ total: 1 });
  const narrow = User.schema.page(User.schema.row.pick("id", "email"));
  expect(parse(narrow, { ...page, rows: [{ id: 1, email: "a@x" }] })).toMatchObject({
    rows: [{ id: 1, email: "a@x" }],
  });
  const rows = (json(narrow) as { properties: { rows: { items: { required: string[] } } } })
    .properties.rows;
  expect(rows.items.required.sort()).toEqual(["email", "id"]);
  expect("~standard" in User.schema.page).toBe(true);
});
