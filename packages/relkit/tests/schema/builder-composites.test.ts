import { describe, expect, test } from "vitest";
import { getJsonSchema, validate, validateSync, s } from "../../src/schema/index.js";

describe("composite schema builders", () => {
  test("validates arrays, objects, and unions at their boundaries", () => {
    expect(s.object({ name: s.string() }).safeParse([])).toMatchObject({
      issues: [{ message: "Expected an object" }],
    });
    expect(s.array(s.number()).safeParse({})).toMatchObject({
      issues: [{ message: "Expected an array" }],
    });
    expect(s.array(s.number()).parse([1, 2])).toEqual([1, 2]);
    expect(s.union([s.literal("one"), s.number()]).parse(2)).toBe(2);
    expect(s.union([s.literal("one"), s.number()]).safeParse(false)).toMatchObject({
      issues: [{ message: "Value did not match any union member" }],
    });
    expect(
      s.union([s.literal("on"), s.literal(1), s.literal(null)]).safeParse("off"),
    ).toMatchObject({
      issues: [{ message: 'Expected one of: "on", 1, null' }],
    });
    const unprojectable = {
      "~standard": {
        version: 1,
        vendor: "foreign",
        validate: (value: unknown) =>
          value instanceof Date ? { value } : { issues: [{ message: "Expected a date" }] },
        jsonSchema: {
          input: () => {
            throw new Error("Date cannot be represented in JSON Schema");
          },
          output: () => ({}),
        },
      },
    } as const;
    expect(s.union([s.literal("now"), unprojectable as never]).safeParse(1)).toMatchObject({
      issues: [{ message: "Value did not match any union member" }],
    });
    expect(s.object({ optional: s.string().optional() }).parse({})).toEqual({});
    expect(s.object({ optional: s.string().optional() }).parse({ optional: undefined })).toEqual({
      optional: undefined,
    });
  });

  test("preserves ordered asynchronous child issues and outputs", async () => {
    const schema = s.object({
      first: s.string().refine(async (value) => value === "yes", "first invalid"),
      second: s.string().refine(async (value) => value === "yes", "second invalid"),
    });
    expect(await validate(schema, { first: "no", second: "no" })).toEqual({
      issues: [
        { message: "first invalid", path: ["first"] },
        { message: "second invalid", path: ["second"] },
      ],
    });
    expect(await validate(schema, { first: "yes", second: "yes" })).toEqual({
      value: { first: "yes", second: "yes" },
    });
    expect(
      await validate(s.array(s.number().transform(async (value) => value * 2)), [1, 2]),
    ).toEqual({
      value: [2, 4],
    });
    expect(
      await validate(
        s.union([
          s.string().refine(async () => false),
          s.number().transform(async (value) => value + 1),
        ]),
        1,
      ),
    ).toEqual({ value: 2 });
  });

  test("projects complete compositions and reports missing directions", () => {
    const schema = s.object({
      names: s.array(s.string().min(1)),
      choice: s.union([s.literal("a"), s.literal("b")]),
      maybe: s.number().optional(),
    });
    expect(getJsonSchema(schema)).toEqual({
      ok: true,
      schema: {
        properties: {
          choice: { anyOf: [{ const: "a" }, { const: "b" }] },
          maybe: { type: "number" },
          names: { items: { minLength: 1, type: "string" }, type: "array" },
        },
        required: ["choice", "names"],
        type: "object",
      },
    });
    expect(getJsonSchema(s.array(s.string().transform(Number)))).toMatchObject({ ok: false });
    expect(getJsonSchema(s.union([s.string(), s.string().transform(Number)]))).toMatchObject({
      ok: false,
    });
    expect(getJsonSchema(s.object({ transformed: s.string().transform(Number) }))).toMatchObject({
      ok: false,
    });
    expect(validateSync(schema, { names: [""], choice: "c" as never })).toEqual({
      issues: [
        { message: "Must contain at least 1 characters", path: ["names", 0] },
        { message: 'Expected one of: "a", "b"', path: ["choice"] },
      ],
    });
  });

  test("projects array and union members in both directions", () => {
    const array = s.array(s.string().default("ready"));
    expect(getJsonSchema(array, { direction: "input" })).toEqual({
      ok: true,
      schema: { type: "array", items: { type: "string" } },
    });
    expect(getJsonSchema(array, { direction: "output" })).toEqual({
      ok: true,
      schema: { type: "array", items: { default: "ready", type: "string" } },
    });
    const union = s.union([s.string(), s.number()]);
    expect(getJsonSchema(union, { direction: "input" })).toEqual({
      ok: true,
      schema: { anyOf: [{ type: "string" }, { type: "number" }] },
    });
    expect(getJsonSchema(union, { direction: "output" })).toEqual({
      ok: true,
      schema: { anyOf: [{ type: "string" }, { type: "number" }] },
    });
  });
});
