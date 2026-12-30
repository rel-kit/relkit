/** Checks that the compared values, the owner and the causes of a diagnostic survive every copy. */
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import {
  createDiagnostic,
  createDiagnosticEffect,
  type DiagnosticInput,
  failureOfDiagnostic,
  formatCiAnnotations,
  formatDiagnostic,
  serializeDiagnostics,
  toCiAnnotations,
} from "../../src/diagnostics/index.js";
import { createFailure } from "../../src/diagnostics/failure/index.js";

const fields = {
  found: "a.b",
  expected: "c.",
  owner: "command",
  causes: [createFailure({ code: "RELKIT_B", message: "inner" })],
} as const;

const diagnostic = createDiagnostic({
  code: "X",
  severity: "error",
  message: "Bad",
  file: "src/a.ts",
  line: 1,
  column: 1,
  ...fields,
});

describe("diagnostic fields", () => {
  it("survive normalization, JSON and CI annotations", () => {
    expect(diagnostic).toMatchObject(fields);
    expect(Object.isFrozen(diagnostic.causes?.[0])).toBe(true);
    expect(JSON.parse(serializeDiagnostics([diagnostic]))[0]).toMatchObject(fields);
    expect(toCiAnnotations([diagnostic])[0]).toMatchObject(fields);
    expect(formatCiAnnotations([diagnostic])).toContain("::Bad%0Ainner");
  });

  it("reach the failure record", () => {
    expect(failureOfDiagnostic(diagnostic)).toMatchObject({
      found: "a.b",
      expected: "c.",
      where: { file: "src/a.ts", line: 1, column: 1, owner: "command" },
      causes: fields.causes,
    });
  });

  it("print in the terminal layout when the caller names one", () => {
    const text = formatDiagnostic(diagnostic, { terminal: { columns: 80 }, command: "check" });

    expect(text).toContain("▲  Bad");
    expect(text).toContain("  Cause    RELKIT_B");
  });
});

it("names the location as the invalid field when a line or a file is not valid", () => {
  const field = (input: Partial<DiagnosticInput>) =>
    Effect.runSync(
      Effect.flip(
        createDiagnosticEffect({ code: "X", severity: "error", message: "Bad", ...input }),
      ),
    ).field;

  expect(field({ file: "src/a.ts", line: 0, column: 1 })).toBe("location");
  expect(field({ file: "src/a.ts" })).toBe("location");
  expect(field({ message: " " })).toBe("message");
});
