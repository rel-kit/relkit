/** Checks that a failure with parts missing or out of range still prints. */
import { describe, expect, it } from "vitest";
import {
  createDiagnostic,
  failureOfDiagnostic,
  formatCiAnnotations,
} from "../../../src/diagnostics/index.js";
import {
  causeOf,
  createFailure,
  issuesFailure,
  redactFailure,
} from "../../../src/diagnostics/failure/index.js";
import {
  failureJson,
  plainLines,
  terminalLines,
} from "../../../src/diagnostics/failure-printer/index.js";

const bare = { code: "RELKIT_UNLISTED", message: "It failed." };

describe("partial failures", () => {
  it("print without a frame when the position is outside the source", () => {
    const failure = createFailure({ ...bare, where: { file: "a.ts", line: 9 }, frame: "one" });

    expect(terminalLines(failure).join("\n")).not.toContain("|");
  });

  it("print a related place without a note", () => {
    const failure = createFailure({ ...bare, related: [{ file: "b.ts", line: 2 }] });

    expect(terminalLines(failure)).toContain("  Related  b.ts:2");
    expect(redactFailure(failure).related).toEqual([{ file: "b.ts", line: 2 }]);
  });

  it("mark information as such", () => {
    const failure = createFailure({ ...bare, severity: "info" });

    expect(terminalLines(failure)[0]).not.toContain("▲");
    expect(plainLines(failure, { severity: true })[0]).toBe("info RELKIT_UNLISTED: It failed.");
  });

  it("have no advice in JSON when neither they nor their cause has any", () => {
    const failure = createFailure({ ...bare, causes: [createFailure(bare)] });

    expect(failureJson(failure)).toEqual({
      ...bare,
      causes: [bare],
    });
  });

  it("keep the wrapper's fix over the catalog's when the cause took its code, in every form", () => {
    const code = "RELKIT_DB_DEPENDENCY";
    const failure = createFailure({
      code,
      message: "The migration failed.",
      fix: { text: "Do this." },
      causes: [causeOf(new Error("boom"), code)],
    });

    expect(plainLines(failure)).toContain("  next: Do this.");
    expect(terminalLines(failure)).toContain("  Fix      Do this.");
    expect(failureJson(failure).fix).toBe("Do this.");
  });

  it("take the fix of the innermost cause in every form", () => {
    const failure = createFailure({
      code: "RELKIT_BUILD_FAILED",
      message: "The build failed.",
      causes: [createFailure({ ...bare, fix: { text: "Do that.", command: "bun add x" } })],
    });

    expect(plainLines(failure)).toContain("  next: Do that.");
    expect(terminalLines(failure)).toContain("  Fix      Do that.");
    expect(failureJson(failure).fix).toBe("Do that. Run `bun add x`.");
  });

  it("keep the layout of a headline's later lines", () => {
    const message = "Type 'a' is not assignable.\n  Property 'b' is missing in type 'c'.";

    expect(terminalLines(createFailure({ ...bare, message }), { columns: 24 })).toContain(
      "     Property 'b' is missing in type 'c'.",
    );
  });

  it("wrap each of several issues and stand for a single one", () => {
    const issues = [
      { code: "RELKIT_A", message: "One." },
      { code: "RELKIT_B", message: "Two." },
    ];

    expect(issuesFailure("RELKIT_A", issues).causes).toHaveLength(2);
    expect(issuesFailure("RELKIT_A", issues.slice(0, 1))).not.toHaveProperty("causes");
    expect(issuesFailure("RELKIT_A", issues).message).toBe("One.; Two.");
  });

  it("carry a diagnostic's related place without a note, and annotate it without causes", () => {
    const diagnostic = createDiagnostic({
      ...bare,
      severity: "warning",
      related: [{ file: "b.ts", line: 1, column: 1 }],
    });

    expect(failureOfDiagnostic(diagnostic, (file) => `text of ${file}`).related).toEqual([
      { file: "b.ts", line: 1, column: 1, frame: "text of b.ts" },
    ]);
    expect(formatCiAnnotations([diagnostic])).toContain("::It failed.");
  });
});
