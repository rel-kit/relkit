/**
 * Checks that the compared values, the owner and the causes of a diagnostic survive every place the
 * CLI stores or sends one: a cached check, the check worker's reply and the build record.
 */
import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { createDiagnostic } from "relkit/diagnostics";
import { codedFailure } from "relkit/diagnostics/failure";
import { buildRecordSchema } from "../../src/cache/build-record.schemas.js";
import { cachedCheckSchema } from "../../src/cache/cache.schemas.js";
import { verdictDiagnosticsJson } from "../../src/cache/typecheck-cache.schemas.js";
import { devCheckResponseSchema } from "../../src/commands/dev-check.schemas.js";

const inner = codedFailure({
  code: "RELKIT_DB_DEPENDENCY",
  message: "@relkit/postgres is not installed.",
  where: { file: "relkit.config.ts" },
  fix: { text: "Add it.", command: "bun add @relkit/postgres", commands: ["check"] },
  output: { source: "bun", text: "resolved 1 package" },
  causes: [codedFailure({ code: "RELKIT_CHECK_FAILED", message: "It could not be read." })],
});

const diagnostics = [
  createDiagnostic({
    code: "RELKIT_ID_INVALID",
    severity: "error",
    message: "The ID is wrong.",
    file: "src/a.ts",
    line: 4,
    column: 2,
    found: "a.b",
    expected: "c.",
    owner: "command",
    causes: [inner],
  }),
];

const replyDiagnostics = devCheckResponseSchema.members[1].fields.result.fields.diagnostics;

describe("a stored or sent diagnostic keeps its fields", () => {
  test.each([
    ["the cached check", cachedCheckSchema.fields.diagnostics],
    ["the check worker's reply", replyDiagnostics],
    ["the build record", buildRecordSchema.fields.result.fields.diagnostics],
  ])("%s", (_name, schema) => {
    const stored = JSON.parse(JSON.stringify(Schema.encodeUnknownSync(schema)(diagnostics)));

    expect(Schema.decodeUnknownSync(schema)(stored)).toEqual(diagnostics);
  });

  test("the type-check verdict", () => {
    const stored = Schema.encodeSync(verdictDiagnosticsJson)(diagnostics);

    expect(Schema.decodeUnknownSync(verdictDiagnosticsJson)(stored)).toEqual(diagnostics);
  });
});
