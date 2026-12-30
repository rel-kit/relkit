/** The parts of a failed request's record: the place, the refused fields and an escaped error. */
import { expect, test } from "vitest";
import { z } from "zod";
import { createObservabilityCollector } from "../../src/observability/index.js";
import { recordEscapedRequest } from "../../src/runtime-hono/escaped-request.js";
import { projectFrame } from "../../src/runtime-hono/project-frame.js";
import { valueFindings } from "../../src/runtime-hono/value-findings.js";

test.each([
  ["Node", "at get (/app/src/a.ts:3:7)", "/app"],
  ["Bun without a name", "at /app/src/a.ts:3:7", "/app"],
  ["an async call", "at async /app/src/a.ts:3:7", "/app/"],
  ["a module URL", "at get (file:///app/src/a.ts:3:7)", "/app"],
  ["Windows", "at get (file:///C:/app/src/a.ts:3:7)", "C:\\app"],
  ["a path with spaces", "at get (file:///my%20app/src/a.ts:3:7)", "/my app"],
  ["a path with parentheses", "at get (/x (b)/src/a.ts:3:7)", "/x (b)"],
  ["a path with a lone percent sign", "at get (file:///100%/src/a.ts:3:7)", "/100%"],
])("the first line of the project is found on a stack of %s", (_name, line, root) => {
  const stack = `Error: no\n    at native\n    at q (${root}/node_modules/pg/a.js:1:1)\n    ${line}`;

  expect(projectFrame(stack, root)).toEqual({ file: "src/a.ts", line: 3, column: 7 });
});

test("a stack without a line of the project gives no place", () => {
  const stack = "Error: no\n    at a (/other/a.ts:1:1)\n    at b (/app/.relkit/build/s.js:1:1)";

  expect(projectFrame(stack, "/app")).toBeUndefined();
  expect(projectFrame("Error: no", "/app")).toBeUndefined();
});

test.each<[string, z.ZodType, unknown, readonly string[]]>([
  [
    "a wrong type in a list",
    z.object({ items: z.array(z.object({ price: z.number() })) }),
    { items: [{ price: "secret" }] },
    ["items.0.price: expected number, received string"],
  ],
  ["a missing field", z.object({ id: z.string() }), {}, ["id: expected string, received nothing"]],
  [
    "a rule",
    z.object({ age: z.number().max(9) }),
    { age: 4711 },
    ["age: received number, which a rule of the schema refuses"],
  ],
  [
    "a rule of an integer",
    z.object({ age: z.int().min(10) }),
    { age: 5 },
    ["age: received number, which a rule of the schema refuses"],
  ],
  [
    "a key that is data",
    z.record(z.string(), z.number()),
    { "ada@example.com": "x" },
    ["[key]: expected number, received string"],
  ],
  ["the whole value", z.string(), null, ["the value: expected string, received null"]],
])("a finding names the path and the kinds, not the value: %s", (_name, schema, value, lines) => {
  const issues = schema.safeParse(value).error?.issues ?? [];

  expect(valueFindings(schema, value, issues)).toEqual(lines);
});

test("a schema that names itself, and a path part that is no key, still give a finding", () => {
  const schema = z.object({ next: z.unknown() });
  Object.assign(schema["~standard"], {
    jsonSchema: { output: () => ({ anyOf: [{ $ref: "#" }], type: "object" }) },
  });
  const path = [null as unknown as string];

  expect(valueFindings(schema, {}, [{ message: "no", path }])).toHaveLength(1);
});

test("many findings end in a count", () => {
  const schema = z.array(z.number());
  const value = Array.from({ length: 13 }, () => "x");
  const findings = valueFindings(schema, value, schema.safeParse(value).error?.issues ?? []);

  expect(findings).toHaveLength(11);
  expect(findings.at(-1)).toBe("and 3 more");
});

test.each([
  ["development", "Error: no pool at secret.example"],
  ["production", "Request failed: UnexpectedDefect (RELKIT_UNEXPECTED_DEFECT)."],
] as const)("an error that left the application is recorded in %s", (mode, message) => {
  const collector = createObservabilityCollector();
  recordEscapedRequest(
    new Request("http://localhost/orders/ada"),
    new Error("no pool at secret.example"),
    { observability: collector, responseMapping: { mode } },
  );
  const logs = collector.read().filter(({ signal }) => signal === "log");

  expect(logs).toHaveLength(1);
  expect(logs[0]).toMatchObject({ message: expect.stringContaining(message) });
  expect(JSON.stringify(logs).includes("/orders/ada")).toBe(mode === "development");
});

test("an error that cannot be read is still recorded, as itself", () => {
  const collector = createObservabilityCollector();
  const error = new Error("no pool");
  Object.defineProperty(error, "code", {
    get: () => {
      throw new Error("not this one");
    },
  });
  recordEscapedRequest(undefined, error, {
    observability: collector,
    responseMapping: { mode: "development" },
  });

  expect(collector.read()[0]).toMatchObject({ message: expect.stringContaining("Error: no pool") });
});

test.each([
  ["development", true],
  ["production", false],
] as const)("the error behind a failure is named in %s: %s", (mode, named) => {
  const collector = createObservabilityCollector();
  const thrown = new Error("The run failed.", { cause: new TypeError("no model answered") });
  recordEscapedRequest(new Request("http://localhost/"), thrown, {
    observability: collector,
    responseMapping: { mode },
  });
  const [log] = collector.read().filter(({ signal }) => signal === "log");

  expect(JSON.stringify(log).includes("caused by TypeError: no model answered")).toBe(named);
});

test("a database error keeps back what the driver said, which quotes stored values", () => {
  const collector = createObservabilityCollector();
  const cause = new Error("Duplicate entry 'ada@example.com'");
  const thrown = Object.assign(new Error("The insert failed.", { cause }), {
    code: "RELKIT_DB_STATEMENT_FAILED",
  });
  recordEscapedRequest(new Request("http://localhost/"), thrown, {
    observability: collector,
    responseMapping: { mode: "development" },
  });

  expect(JSON.stringify(collector.read())).not.toContain("ada@example.com");
});

test("a password in a URL is masked in the message and the stack", () => {
  const collector = createObservabilityCollector();
  const thrown = new Error("no answer from postgres://app:hunter2@db/shop");
  recordEscapedRequest(new Request("http://localhost/"), thrown, {
    observability: collector,
    responseMapping: { mode: "development" },
  });

  expect(JSON.stringify(collector.read())).toContain("@db/shop");
  expect(JSON.stringify(collector.read())).not.toContain("hunter2");
});
