/** What the generated form sends, for the schemas `s` writes. */
import { expect, test } from "bun:test";
import { getJsonSchema, s } from "../../packages/relkit/src/schema/index.ts";
import {
  JsonText,
  jsonTextOf,
  schemaInput,
  typedValue,
} from "../../apps/inspector/lib/schema-input.ts";
import { schemaFields } from "../../apps/inspector/lib/schema-model.ts";
import { formValues, themeField } from "../../apps/inspector/lib/template-model.ts";

type Schema = Parameters<typeof getJsonSchema>[0];

function jsonOf(schema: Schema): unknown {
  const written = getJsonSchema(schema, { direction: "input" });
  if (!("schema" in written)) throw new Error("The schema has no JSON form.");
  return written.schema;
}

/** An example that is loaded into the form and sent as it is. */
function sentExample(schema: Schema, example: unknown) {
  const json = jsonOf(schema);
  return schemaInput(json, formValues(json, example));
}

const nullable = s.object({ note: s.string().nullable() });
const text = s.object({ note: s.string() });

test("an example is sent as it was written", () => {
  const cases: readonly (readonly [Schema, object])[] = [
    [nullable, { note: null }],
    [nullable, { note: "12345" }],
    [nullable, { note: "" }],
    [text, { note: "" }],
    [s.object({ note: s.string().nullable().default("x") }), { note: null }],
    [s.object({ code: s.union([s.literal("1"), s.literal("2")]) }), { code: "1" }],
    [s.object({ code: s.union([s.literal(1), s.literal(2)]) }), { code: 1 }],
    [s.object({ code: s.union([s.string(), s.number()]) }), { code: "42" }],
    [s.object({ code: s.union([s.string(), s.number()]) }), { code: 42 }],
    [s.object({ code: s.union([s.string(), s.object({ a: s.number() })]) }), { code: { a: 1 } }],
    [s.object({ count: s.number().nullable() }), { count: 5 }],
    [s.object({ count: s.number().nullable() }), { count: null }],
    [s.object({ on: s.boolean().nullable() }), { on: false }],
    [s.object({ tags: s.array(s.string()).nullable() }), { tags: ["1"] }],
    [s.object({ tags: s.array(s.string()) }), { tags: ["1"] }],
  ];
  for (const [schema, example] of cases)
    expect(sentExample(schema, example)).toEqual({ value: example, errors: [] });
});

test("a typed value takes the type of a branch, and JSON only without a text one", () => {
  const typed = (schema: Schema, note: unknown) => schemaInput(jsonOf(schema), { note }).value;
  expect(typed(nullable, "null")).toEqual({ note: "null" });
  expect(typed(s.object({ note: s.number().nullable() }), "7")).toEqual({ note: 7 });
  expect(typed(s.object({ note: s.union([s.number(), s.boolean()]) }), "true")).toEqual({
    note: true,
  });
  expect(typed(s.object({ note: s.array(s.number()) }), "[1]")).toEqual({ note: [1] });
});

test("beside literal texts, a typed value is one of them or JSON", () => {
  const mode = jsonOf(s.object({ note: s.union([s.literal("auto"), s.number()]) }));
  expect(schemaInput(mode, { note: "auto" }).value).toEqual({ note: "auto" });
  expect(schemaInput(mode, { note: "5" }).value).toEqual({ note: 5 });
  expect(schemaInput(mode, { note: "" }).errors).toEqual(["note is required."]);
  expect(schemaFields(mode)[0]).toMatchObject({ takesJson: false, takesEmpty: false });
});

test("beside a free text, a typed value is text, and JSON once that is chosen", () => {
  const cases: readonly (readonly [Schema, string, unknown])[] = [
    [s.union([s.string(), s.array(s.string())]), '["a","b"]', ["a", "b"]],
    [s.union([s.string(), s.object({ a: s.number() })]), '{"a":1}', { a: 1 }],
    [s.union([s.string(), s.number()]), "42", 42],
    [s.union([s.string(), s.boolean()]), "true", true],
    [s.union([s.string(), s.number()]).nullable(), "42", 42],
  ];
  for (const [field, typed, parsed] of cases) {
    const json = jsonOf(s.object({ note: field }));
    expect(schemaFields(json)[0]).toMatchObject({ takesJson: true });
    expect(schemaInput(json, { note: typed }).value).toEqual({ note: typed });
    expect(schemaInput(json, { note: new JsonText(typed) }).value).toEqual({ note: parsed });
  }
  expect(schemaFields(jsonOf(nullable))[0]).toMatchObject({ takesJson: false });
  expect(schemaFields(jsonOf(text))[0]).toMatchObject({ takesJson: false });
});

test("JSON that does not parse is an error at its field, and blank JSON is missing", () => {
  const json = jsonOf(s.object({ note: s.union([s.string(), s.number()]), id: s.string() }));
  expect(schemaInput(json, { note: new JsonText("{a"), id: "1" })).toEqual({
    errors: ["note is not valid JSON."],
  });
  expect(schemaInput(json, { note: new JsonText(" ") }).errors).toEqual([
    "id is required.",
    "note is required.",
  ]);
});

test("an example that is not text loads as JSON, and an edit keeps its type", () => {
  const json = jsonOf(s.object({ note: s.union([s.string(), s.object({ a: s.number() })]) }));
  const field = schemaFields(json)[0]!;
  const { note } = formValues(json, { note: { a: 1 } });
  expect(jsonTextOf(field, note)).toBe('{"a":1}');
  expect(schemaInput(json, { note: typedValue(field, note, '{"a":2}') }).value).toEqual({
    note: { a: 2 },
  });
  expect(typedValue(field, note, "")).toEqual(new JsonText(""));
  expect(jsonTextOf(field, "42")).toBeUndefined();
  expect(jsonTextOf(field, null)).toBeUndefined();
  expect(typedValue(field, "42", "43")).toBe("43");
  expect(typedValue(field, "42", "")).toBeUndefined();
});

test("a field nobody filled in is missing, and null and the empty text are not", () => {
  expect(schemaInput(jsonOf(nullable), {}).errors).toEqual(["note is required."]);
  expect(schemaInput(jsonOf(nullable), { note: null }).value).toEqual({ note: null });
  expect(schemaInput(jsonOf(text), { note: "" }).value).toEqual({ note: "" });
  const number = jsonOf(s.object({ note: s.number() }));
  expect(schemaInput(number, { note: "" }).errors).toEqual(["note is required."]);
  const optional = jsonOf(s.object({ note: s.string().optional() }));
  expect(schemaInput(optional, { note: undefined }).value).toEqual({});
});

test("a field says which choices its schema leaves open", () => {
  const field = (schema: Schema) => schemaFields(jsonOf(schema))[0]!;
  expect(field(nullable)).toMatchObject({ type: "string", nullable: true, takesEmpty: true });
  expect(field(text)).toMatchObject({ type: "string", nullable: false, takesEmpty: true });
  expect(field(s.object({ note: s.string().min(1) }))).toMatchObject({ takesEmpty: false });
  expect(field(s.object({ note: s.number() }))).toMatchObject({ takesEmpty: false });
  const literals = field(s.object({ code: s.union([s.literal("1"), s.literal(2)]).nullable() }));
  expect(literals).toMatchObject({ options: ["1", 2], nullable: true, takesEmpty: false });
  const typeList = { type: "object", properties: { note: { type: ["string", "null"] } } };
  expect(schemaFields(typeList)[0]).toMatchObject({ type: "string", nullable: true });
});

test("a theme written as a union of literals is found", () => {
  const theme = s.object({ theme: s.union([s.literal("light"), s.literal("dark")]) });
  expect(themeField(jsonOf(theme))).toEqual({ light: "light", dark: "dark" });
});
