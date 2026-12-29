/**
 * Checks what the launcher and a built server load with the failure entries: neither entry reaches
 * Effect, and the record and the layouts reach no code catalog.
 */
import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { codedFailure } from "../../../src/diagnostics/failure/index.js";
import { plainLines } from "../../../src/diagnostics/failure-printer/plain.js";

const diagnostics = join(import.meta.dirname, "../../../src/diagnostics");
const RUNTIME_IMPORT = /^(?:import|export)(?! type)[^;]*?from "([^"]+)";/gmu;

/** Every module an entry loads: files by their path, packages by their name. */
function loadedBy(entry: string): ReadonlySet<string> {
  const found = new Set<string>();
  const visit = (file: string) => {
    const name = relative(diagnostics, file);
    if (found.has(name)) {
      return;
    }

    found.add(name);
    for (const [, target = ""] of readFileSync(file, "utf8").matchAll(RUNTIME_IMPORT)) {
      if (target.startsWith(".")) {
        visit(join(dirname(file), target.replace(/\.js$/u, ".ts")));
      } else {
        found.add(target);
      }
    }
  };
  visit(join(diagnostics, entry));

  return found;
}

describe("failure entries", () => {
  it("load no package at all, so no Effect module", () => {
    for (const entry of ["failure/index.ts", "failure-printer/index.ts"]) {
      expect([...loadedBy(entry)].filter((name) => !name.endsWith(".ts"))).toEqual([]);
    }
  });

  it("give the launcher nothing but Node's own modules", () => {
    const packages = [...loadedBy("../launcher/index.ts")].filter((name) => !name.includes("."));

    expect(packages.filter((name) => !name.startsWith("node:"))).toEqual([]);
  });

  it("load the catalog only through the printer's entry", () => {
    const codes = (entry: string) =>
      [...loadedBy(entry)].filter((name) => name.startsWith("codes/")).length;

    expect(codes("failure/index.ts")).toBe(0);
    expect(codes("failure-printer/plain.ts")).toBe(0);
    expect(codes("failure-printer/index.ts")).toBeGreaterThan(0);
  });

  it("print the advice an error carries without the catalog", () => {
    const failure = codedFailure({
      code: "RELKIT_ID_INVALID",
      message: "The ID is wrong.",
      fix: { text: "Rename it." },
    });

    expect(plainLines(failure)).toEqual([
      "RELKIT_ID_INVALID: The ID is wrong.",
      "  next: Rename it.",
      "  docs: https://relkit.dev/docs/errors/relkit-id-invalid",
    ]);
  });
});
