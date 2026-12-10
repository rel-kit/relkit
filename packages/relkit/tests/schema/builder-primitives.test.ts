import { describe, expect, test } from "vitest";
import { getJsonSchema, SchemaValidationError, validateSync, s } from "../../src/schema/index.js";

describe("primitive schema builders", () => {
  test("covers each primitive builder and literal boundary", () => {
    expect(s.boolean().parse(true)).toBe(true);
    expect(s.boolean().safeParse("true")).toMatchObject({
      issues: [{ message: "Expected boolean" }],
    });
    expect(s.unknown().parse({ a: 1 })).toEqual({ a: 1 });
    expect(s.any().parse(null)).toBeNull();
    expect(getJsonSchema(s.unknown())).toEqual({ ok: true, schema: {} });
    expect(getJsonSchema(s.any())).toEqual({ ok: true, schema: {} });
    expect(getJsonSchema(s.boolean())).toEqual({ ok: true, schema: { type: "boolean" } });
    expect(s.null().parse(null)).toBeNull();
    expect(s.null().safeParse(undefined)).toMatchObject({ issues: [{ message: "Expected null" }] });
    expect(s.void().parse(undefined)).toBeUndefined();
    expect("undefined" in s).toBe(false);
    expect(s.void().safeParse(1)).toMatchObject({ issues: [{ message: "Expected undefined" }] });
    expect(s.literal("ready").parse("ready")).toBe("ready");
    expect(s.literal(0).safeParse(-0)).toMatchObject({ issues: [{ message: "Expected 0" }] });
    expect(getJsonSchema(s.literal(undefined))).toEqual({
      ok: true,
      schema: { "x-relkit-void": true },
    });
    expect(getJsonSchema(s.literal(true))).toEqual({ ok: true, schema: { const: true } });
  });

  test("applies string refinements and directional projections", () => {
    const schema = s.string().min(2).max(4).email();
    expect(schema.safeParse("a")).toMatchObject({
      issues: [{ message: "Must contain at least 2 characters" }],
    });
    expect(schema.safeParse("abcde")).toMatchObject({
      issues: [{ message: "Must contain at most 4 characters" }],
    });
    expect(s.string().email().safeParse("bad")).toMatchObject({
      issues: [{ message: "Expected an email address" }],
    });
    expect(s.string().uuid().parse("550e8400-e29b-41d4-a716-446655440000")).toBe(
      "550e8400-e29b-41d4-a716-446655440000",
    );
    expect(s.string().uuid().safeParse("bad")).toMatchObject({
      issues: [{ message: "Expected a UUID" }],
    });
    expect(s.string().datetime().parse("2026-09-23T00:00:00Z")).toBe("2026-09-23T00:00:00Z");
    expect(s.string().datetime().safeParse("bad")).toMatchObject({
      issues: [{ message: "Expected an ISO datetime" }],
    });
    expect(getJsonSchema(s.string().min(2).max(4))).toEqual({
      ok: true,
      schema: { maxLength: 4, minLength: 2, type: "string" },
    });
  });

  test("applies number refinements and rejects non-finite values", () => {
    expect(s.number().safeParse(Infinity)).toMatchObject({
      issues: [{ message: "Expected a finite number" }],
    });
    expect(s.number().min(2).safeParse(1)).toMatchObject({
      issues: [{ message: "Must be at least 2" }],
    });
    expect(s.number().max(2).safeParse(3)).toMatchObject({
      issues: [{ message: "Must be at most 2" }],
    });
    expect(s.number().int().safeParse(1.5)).toMatchObject({
      issues: [{ message: "Expected an integer" }],
    });
    expect(s.number().positive().safeParse(0)).toMatchObject({
      issues: [{ message: "Expected a positive number" }],
    });
    expect(s.number().nonnegative().safeParse(-1)).toMatchObject({
      issues: [{ message: "Expected a nonnegative number" }],
    });
    expect(s.number().min(0).max(2).int().positive().parse(1)).toBe(1);
    expect(getJsonSchema(s.number().int().positive())).toEqual({
      ok: true,
      schema: { exclusiveMinimum: 0, type: "integer" },
    });
  });

  test("keeps parsing and refinement compatibility", async () => {
    const schema = s.string().optional().nullable().default("fallback");
    expect(schema.parse(undefined)).toBe("fallback");
    expect(schema.parse(null)).toBeNull();
    expect(schema.safeParse(1)).toMatchObject({ issues: [{ message: "Expected a string" }] });
    expect(() => s.string().parse(1)).toThrow(SchemaValidationError);
    expect(
      await s
        .string()
        .transform(async (value) => value.toUpperCase())
        .parseAsync("ok"),
    ).toBe("OK");
    expect(
      await s
        .number()
        .refine(async (value) => value > 0)
        .safeParse(0),
    ).toMatchObject({
      issues: [{ message: "Invalid value" }],
    });
    expect(
      validateSync(
        s.string().refine((value) => value !== "bad", "custom"),
        "bad",
      ),
    ).toMatchObject({
      issues: [{ message: "custom" }],
    });
    expect(() =>
      s
        .string()
        .transform(async (value) => value)
        .parse("ok"),
    ).toThrow("Schema validation is asynchronous");
  });
});
