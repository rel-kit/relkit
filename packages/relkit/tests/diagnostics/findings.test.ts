/** Findings of TypeScript and the bundler in a terminal and when redirected. */
import { describe, expect, it } from "vitest";
import { formatDiagnostics, type DiagnosticInput } from "../../src/diagnostics/index.js";

const LONG = `{ ${"value: string; ".repeat(12)}}`;
const typeError = (column: number, message: string, line = 2): DiagnosticInput => ({
  code: "TS2322",
  severity: "error",
  message,
  file: "src/a.ts",
  line,
  column,
});
const three = [
  typeError(7, `Type 'string' is not assignable to type '${LONG}'.`),
  typeError(12, "Second."),
  typeError(20, "Third."),
];
const source = () => "const a = 1;\nconst b: Long = c(d);\nconst e = 2;";
const terminal = { columns: 100 };

describe("findings in a terminal", () => {
  it("prints three errors of one line under one location, then counts them", () => {
    const text = formatDiagnostics(three, { terminal, source });

    expect(text.match(/Where/gu)).toHaveLength(1);
    expect(text).toContain("▲  3 type errors in src/a.ts");
    expect(text).toContain("> 2 | const b: Long = c(d);");
    expect(text).toContain("Cause    TS2322: Second.");
    expect(text).not.toContain(LONG);
    expect(text).toContain("…'.");
    expect(text.split("\n").at(-1)).toBe("3 type errors in 1 file.");
  });

  it("keeps long types whole with --verbose", () => {
    const text = formatDiagnostics(three, { terminal: { ...terminal, verbose: true } });

    // The type wraps at the terminal width, with every word kept.
    expect(text.replace(/\s+/gu, " ")).toContain(LONG);
  });

  it("keeps errors of other lines apart and counts every tool", () => {
    const text = formatDiagnostics(
      [
        typeError(1, "First."),
        typeError(1, "Later.", 3),
        { ...typeError(1, "Could not resolve."), code: "RELKIT_BUILD_FAILED", file: "src/b.ts" },
      ],
      { terminal },
    );

    expect(text.match(/Where/gu)).toHaveLength(3);
    expect(text.split("\n").at(-1)).toBe("2 type errors in 1 file. 1 bundler error in 1 file.");
  });

  it("groups the errors of a line around a finding of RelKit, and keeps a long path whole", () => {
    const path = `./${"nested/".repeat(12)}missing.js`;
    const text = formatDiagnostics(
      [
        typeError(1, `Cannot find module '${path}'.`),
        { ...typeError(5, "Old."), code: "RELKIT_X", severity: "warning" },
        typeError(9, "Second."),
      ],
      { terminal: { columns: 200 } },
    );

    expect(text).toContain("2 type errors in src/a.ts");
    expect(text).toContain(path);
  });

  it("counts nothing for RelKit's own findings", () => {
    const text = formatDiagnostics([{ code: "RELKIT_X", severity: "error", message: "No." }], {
      terminal,
    });

    expect(text).toBe("▲  No.\n\n  Cause    RELKIT_X");
  });
});

it("neither groups nor shortens redirected findings", () => {
  const text = formatDiagnostics(three);

  expect(text).toContain(LONG);
  expect(text.split("\n").filter((line) => line.startsWith("src/a.ts:2:"))).toHaveLength(3);
  expect(text).not.toContain("type errors");
});
